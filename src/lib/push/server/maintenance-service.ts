import { publishPendingNotices } from "./schedule-service";
import type { PushRepository, PushScheduler } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Subscriptions with no successful delivery or re-registration for this long are removed. */
export const STALE_SUBSCRIPTION_MS = 30 * DAY_MS;
/** Page size per Firestore query during daily room scans. */
export const MAINTENANCE_ROOM_LIMIT = 300;
/** Hard upper bound across all paginated pages so one cron run stays within function limits. */
export const MAINTENANCE_MAX_ROOMS = 1_500;
export const MAINTENANCE_DELETE_LIMIT = 300;

export interface MaintenanceSummary {
  roomsScanned: number;
  noticesPublished: number;
  noticesPruned: number;
  roomsDeleted: number;
  subscriptionsDeleted: number;
  syncRoomsDeleted: number;
  limited: boolean;
}

export interface MaintenanceDependencies {
  repo: PushRepository;
  scheduler: PushScheduler;
  cleanupSyncRooms: boolean;
  /** Optional override for cursor page size (defaults to `MAINTENANCE_ROOM_LIMIT`). */
  pageSize?: number;
  /** Optional override for total rooms scanned per run (defaults to `MAINTENANCE_MAX_ROOMS`). */
  maxRooms?: number;
}

/**
 * Daily housekeeping, triggered once per day by the hosting cron:
 * 1. Publishes notices that entered the 7-day delay window since they were uploaded.
 * 2. Prunes sent notices and notices more than a day old.
 * 3. Deletes rooms with no subscribers that were idle for a day.
 * 4. Deletes subscriptions not seen for 30 days.
 * 5. Optionally deletes expired Live Sync rooms when Firestore TTL is unavailable.
 */
export async function runDailyMaintenance(
  deps: MaintenanceDependencies,
  nowMs: number,
): Promise<MaintenanceSummary> {
  const { repo, scheduler } = deps;
  const pageSize = Math.max(1, deps.pageSize ?? MAINTENANCE_ROOM_LIMIT);
  const maxRooms = Math.max(1, deps.maxRooms ?? MAINTENANCE_MAX_ROOMS);
  const summary: MaintenanceSummary = {
    roomsScanned: 0,
    noticesPublished: 0,
    noticesPruned: 0,
    roomsDeleted: 0,
    subscriptionsDeleted: 0,
    syncRoomsDeleted: 0,
    limited: false,
  };

  summary.subscriptionsDeleted = await repo.deleteStaleSubscriptions(
    nowMs - STALE_SUBSCRIPTION_MS,
    MAINTENANCE_DELETE_LIMIT,
  );

  const start = await repo.readMaintenanceCursor();
  let cursor = start;
  let wrapped = false;
  while (summary.roomsScanned < maxRooms) {
    const batchLimit = Math.min(pageSize, maxRooms - summary.roomsScanned);
    const rows = await repo.listRooms(batchLimit, cursor);
    const page = wrapped && start ? rows.filter(({ roomTag }) => roomTag <= start) : rows;

    for (const { roomTag, room } of page) {
      summary.roomsScanned += 1;
      const subscribers = await repo.listRoomSubscriptions(roomTag);
      if (subscribers.length === 0 && room.updatedAtMs < nowMs - DAY_MS) {
        if (await repo.deleteIdleRoom(roomTag, nowMs - DAY_MS)) summary.roomsDeleted += 1;
        continue;
      }

      const keep = room.notices.filter((notice) => !notice.sent && notice.fireAtMs > nowMs - DAY_MS);
      let current = room;
      let versionConflicted = false;
      if (keep.length !== room.notices.length) {
        let prunedInTx = 0;
        const updated = await repo.updateRoom(roomTag, (latest) => {
          if (latest.scheduleVersion !== room.scheduleVersion) return null;
          // Preserve concurrent delivery claims and publication receipts.
          const nextNotices = latest.notices.filter((n) => !n.sent && n.fireAtMs > nowMs - DAY_MS);
          prunedInTx = latest.notices.length - nextNotices.length;
          return { ...latest, notices: nextNotices };
        });
        if (updated) {
          summary.noticesPruned += prunedInTx;
          current = updated;
        } else {
          // A concurrent schedule upload already replaced this room; skip stale publish work.
          versionConflicted = true;
        }
      }

      if (subscribers.length > 0 && !versionConflicted) {
        const result = await publishPendingNotices(repo, scheduler, roomTag, current, nowMs);
        summary.noticesPublished += result.published;
        summary.limited ||= result.limited;
      }
    }

    // Checkpoint complete pages so timeouts or the daily cap cannot starve later rooms.
    if (page.length < batchLimit) {
      if (cursor) await repo.saveMaintenanceCursor(null);
      if (!start || wrapped) break;
      cursor = undefined;
      wrapped = true;
    } else {
      cursor = page[page.length - 1].roomTag;
      await repo.saveMaintenanceCursor(cursor);
    }
  }

  if (deps.cleanupSyncRooms) {
    summary.syncRoomsDeleted = await repo.deleteExpiredSyncRooms(
      new Date(nowMs),
      MAINTENANCE_DELETE_LIMIT,
    );
  }
  return summary;
}
