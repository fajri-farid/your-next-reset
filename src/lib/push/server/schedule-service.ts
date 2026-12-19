import {
  fingerprintPushSchedule,
  type PushNotice,
} from "@/features/push/engine/push-schedule";
import type { ScheduleRequest, ScheduleResponse } from "@/lib/push/contract";
import { verifyRoomKey, type ServiceResult } from "./subscription-service";
import type { PushRepository, PushRoomRecord, PushScheduler, StoredNotice } from "./types";

/** QStash Free allows up to 7 days of delay; keep a one-hour safety margin. */
export const PUBLISH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000 - 60 * 60 * 1000;

/** Notices that should be queued now: inside the delay window and not yet queued or sent. */
export function selectPublishable(notices: readonly StoredNotice[], nowMs: number): StoredNotice[] {
  return notices.filter(
    (notice) =>
      !notice.published &&
      !notice.sent &&
      notice.fireAtMs > nowMs &&
      notice.fireAtMs <= nowMs + PUBLISH_WINDOW_MS,
  );
}

/**
 * Publishes the room's due notices for `version` and records message ids, unless a newer
 * upload replaced the schedule in the meantime. Shared by uploads and daily maintenance.
 */
export async function publishPendingNotices(
  repo: PushRepository,
  scheduler: PushScheduler,
  roomTag: string,
  room: PushRoomRecord,
  nowMs: number,
): Promise<{ limited: boolean; published: number }> {
  const pending = selectPublishable(room.notices, nowMs);
  if (pending.length === 0) return { limited: false, published: 0 };

  const { messageIds, limited } = await scheduler.publish({
    roomTag,
    version: room.scheduleVersion,
    notices: pending,
  });
  const publishedKeys = Object.keys(messageIds);
  if (publishedKeys.length > 0) {
    await repo.updateRoom(roomTag, (current) => {
      if (current.scheduleVersion !== room.scheduleVersion) return null;
      return {
        ...current,
        notices: current.notices.map((notice) =>
          messageIds[notice.key]
            ? { ...notice, published: true, messageId: messageIds[notice.key] }
            : notice,
        ),
      };
    });
  }
  return { limited, published: publishedKeys.length };
}

function toStored(notices: readonly PushNotice[]): StoredNotice[] {
  return notices.map((notice) => ({ ...notice, published: false, sent: false, messageId: null }));
}

type UploadOutcome =
  | { kind: "limited" }
  | { kind: "forbidden" }
  | { kind: "stale" }
  | { kind: "unchanged"; room: PushRoomRecord }
  | { kind: "replaced"; room: PushRoomRecord; previousMessageIds: string[] };

/**
 * Replaces a room's schedule with a freshly computed one.
 *
 * - Rooms without subscribers answer `{ active: false }` so uploading devices back off.
 * - Uploads computed from an older app state than the stored one are rejected (`409`).
 * - Identical schedules keep the current version, so reopening the app does not re-queue anything.
 * - Replaced schedules bump `scheduleVersion`; old queued messages are cancelled best-effort and
 *   are ignored at delivery time anyway because their version no longer matches.
 */
export async function uploadRoomSchedule(
  deps: { repo: PushRepository; scheduler: PushScheduler },
  input: ScheduleRequest,
  nowMs: number,
): Promise<ServiceResult<ScheduleResponse>> {
  const { repo, scheduler } = deps;
  const room = await repo.getRoom(input.roomTag);
  if (!room) return { status: 200, body: { active: false } };
  if (!verifyRoomKey(room.authHash, input.pushRoomKey)) {
    return { status: 403, body: { error: "room_key_mismatch" } };
  }
  const subscribers = await repo.listRoomSubscriptions(input.roomTag, 1);
  if (subscribers.length === 0) return { status: 200, body: { active: false } };

  const fingerprint = fingerprintPushSchedule(input.notices);
  let outcome: UploadOutcome = { kind: "stale" };
  await repo.updateRoom(input.roomTag, (current) => {
    // A room can be removed and recreated between the initial read and this transaction.
    if (current.authHash !== room.authHash) {
      outcome = { kind: "forbidden" };
      return null;
    }
    if (input.stateUpdatedAtMs < current.stateUpdatedAtMs) {
      outcome = { kind: "stale" };
      return null;
    }
    // Charge only actual changes or attempts to queue pending notices. Identical
    // checkpoints with no pending work stay read-only across all server instances.
    const identical = current.fingerprint === fingerprint;
    if (identical && input.stateUpdatedAtMs === current.stateUpdatedAtMs &&
        selectPublishable(current.notices, nowMs).length === 0) {
      outcome = { kind: "unchanged", room: current };
      return null;
    }
    const minute = Math.floor(nowMs / 60_000);
    const count = current.scheduleBudget?.minute === minute ? current.scheduleBudget.count + 1 : 1;
    if (count > 120) {
      outcome = { kind: "limited" };
      return null;
    }
    const scheduleBudget = { minute, count };
    if (identical) {
      // Even identical schedules advance the checkpoint against delayed writes.
      const updated = { ...current, scheduleBudget, stateUpdatedAtMs: input.stateUpdatedAtMs, updatedAtMs: nowMs };
      outcome = { kind: "unchanged", room: updated };
      return updated;
    }
    const next: PushRoomRecord = {
      ...current,
      scheduleBudget,
      scheduleVersion: current.scheduleVersion + 1,
      stateUpdatedAtMs: input.stateUpdatedAtMs,
      fingerprint,
      notices: toStored(input.notices),
      updatedAtMs: nowMs,
    };
    outcome = {
      kind: "replaced",
      room: next,
      previousMessageIds: current.notices
        .filter((notice) => notice.published && !notice.sent && notice.messageId)
        .map((notice) => notice.messageId as string),
    };
    return next;
  });

  const settled = outcome as UploadOutcome;
  if (settled.kind === "limited") return { status: 429, body: { error: "rate_limited" } };
  if (settled.kind === "forbidden") return { status: 403, body: { error: "room_key_mismatch" } };
  if (settled.kind === "stale") return { status: 409, body: { error: "stale_state" } };
  if (settled.kind === "unchanged") {
    // Still publish anything that entered the delay window since the last upload.
    const { limited } = await publishPendingNotices(repo, scheduler, input.roomTag, settled.room, nowMs);
    return { status: 200, body: { active: true, version: settled.room.scheduleVersion, limited } };
  }

  const { limited } = await publishPendingNotices(repo, scheduler, input.roomTag, settled.room, nowMs);
  if (settled.previousMessageIds.length > 0) {
    await scheduler.cancel(settled.previousMessageIds).catch(() => undefined);
  }
  return { status: 200, body: { active: true, version: settled.room.scheduleVersion, limited } };
}
