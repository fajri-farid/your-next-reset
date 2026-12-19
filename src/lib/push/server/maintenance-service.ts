import { publishPendingNotices } from "./schedule-service";
import type { PushRepository, PushScheduler } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Subscriptions with no successful delivery or re-registration for this long are removed. */
export const STALE_SUBSCRIPTION_MS = 30 * DAY_MS;
/** Per-run caps keep one maintenance run well inside the free daily Firestore quotas. */
export const MAINTENANCE_ROOM_LIMIT = 300;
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

/**
 * Daily housekeeping, triggered once per day by the hosting cron:
 * 1. Publishes notices that entered the 7-day delay window since they were uploaded.
 * 2. Prunes sent notices and notices more than a day old.
 * 3. Deletes rooms with no subscribers that were idle for a day.
 * 4. Deletes subscriptions not seen for 30 days.
 * 5. Optionally deletes expired Live Sync rooms when Firestore TTL is unavailable.
 */
export async function runDailyMaintenance(
  deps: { repo: PushRepository; scheduler: PushScheduler; cleanupSyncRooms: boolean },
  nowMs: number,
): Promise<MaintenanceSummary> {
  const { repo, scheduler } = deps;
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

  for (const { roomTag, room } of await repo.listRooms(MAINTENANCE_ROOM_LIMIT)) {
    summary.roomsScanned += 1;
    const subscribers = await repo.listRoomSubscriptions(roomTag);
    if (subscribers.length === 0 && room.updatedAtMs < nowMs - DAY_MS) {
      if (await repo.deleteIdleRoom(roomTag, nowMs - DAY_MS)) summary.roomsDeleted += 1;
      continue;
    }

    const keep = room.notices.filter((notice) => !notice.sent && notice.fireAtMs > nowMs - DAY_MS);
    let current = room;
    if (keep.length !== room.notices.length) {
      summary.noticesPruned += room.notices.length - keep.length;
      current =
        (await repo.updateRoom(roomTag, (latest) =>
          latest.scheduleVersion === room.scheduleVersion ? {
            ...latest,
            // Preserve concurrent delivery claims and publication receipts.
            notices: latest.notices.filter((n) => !n.sent && n.fireAtMs > nowMs - DAY_MS),
          } : null,
        )) ?? room;
    }

    if (subscribers.length > 0) {
      const result = await publishPendingNotices(repo, scheduler, roomTag, current, nowMs);
      summary.noticesPublished += result.published;
      summary.limited ||= result.limited;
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
