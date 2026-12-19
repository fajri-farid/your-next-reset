import type { PushPayload } from "@/lib/push/contract";
import type { PushRepository, PushSender, StoredNotice } from "./types";

/** Reset alerts lose their value quickly; voucher deadlines stay relevant longer. */
const DEFAULT_TTL_SECONDS = 60 * 60;
const BONUS_EXPIRY_TTL_SECONDS = 6 * 60 * 60;

export type DeliverResult =
  | { status: 200; outcome: "sent" | "stale" | "already_sent" | "no_subscribers" }
  | { status: 500; outcome: "retry" };

function ttlFor(notice: StoredNotice): number {
  if (notice.items.every((item) => item.kind.endsWith("-soon"))) return 5 * 60;
  return notice.items.every((item) => item.kind === "bonus-expiring")
    ? BONUS_EXPIRY_TTL_SECONDS
    : DEFAULT_TTL_SECONDS;
}

/** Builds the payload the service worker renders; `tag` collapses duplicates on the device. */
export function buildPushPayload(notice: StoredNotice): PushPayload {
  return { v: 1, fireAtMs: notice.fireAtMs, tag: `nr-${notice.key}`, items: notice.items };
}

/**
 * Handles one QStash delivery for a room notice.
 *
 * - Version or already-sent mismatches answer `200` without sending, so stale messages
 *   left over from an older schedule never notify and are never retried.
 * - Subscriptions permanently rejected by the push service (`404`/`410`) are deleted.
 * - A short transactional lease guards concurrent callbacks. Persist successes so
 *   a retry after partial failure only targets devices that missed the alert.
 */
export async function deliverRoomNotice(
  deps: { repo: PushRepository; sender: PushSender },
  message: { roomTag: string; key: string; version: number },
  nowMs: number,
): Promise<DeliverResult> {
  const { repo, sender } = deps;
  const { roomTag, key, version } = message;
  const lease = nowMs + 30_000;
  let skipped: DeliverResult = { status: 200, outcome: "stale" };
  const claimed = await repo.updateRoom(roomTag, (room) => {
    skipped = { status: 200, outcome: "stale" };
    if (room.scheduleVersion !== version) return null;
    const notice = room.notices.find((n) => n.key === key);
    if (!notice) return null;
    if (notice.sent) {
      skipped = { status: 200, outcome: "already_sent" };
      return null;
    }
    if ((notice.sendingUntilMs ?? 0) > nowMs || nowMs < notice.fireAtMs) {
      skipped = { status: 500, outcome: "retry" };
      return null;
    }
    if (nowMs >= notice.fireAtMs + ttlFor(notice) * 1000) return null;
    return {
      ...room,
      notices: room.notices.map((n) => n.key === key ? { ...n, sendingUntilMs: lease } : n),
    };
  });
  const notice = claimed?.notices.find((n) => n.key === key);
  if (!notice) return skipped;

  const delivered = new Set(notice.deliveredTo);
  const subscriptions = await repo.listRoomSubscriptions(roomTag);
  const payload = buildPushPayload(notice);
  const ttlSeconds = ttlFor(notice) - Math.floor((nowMs - notice.fireAtMs) / 1000);
  const outcomes = await Promise.all(subscriptions.map(async (sub) => {
    if (delivered.has(sub.subId)) return "sent";
    const outcome = await sender.send(sub, payload, { ttlSeconds, topic: key }).catch(() => "failed");
    if (outcome === "gone") await repo.deleteSubscription(sub.subId).catch(() => undefined);
    if (outcome === "sent") {
      delivered.add(sub.subId);
      await repo.touchSubscription(sub.subId, nowMs).catch(() => undefined);
    }
    return outcome;
  }));
  const retry = outcomes.includes("failed");
  await repo.updateRoom(roomTag, (current) => {
    if (current.scheduleVersion !== version) return null;
    return {
      ...current,
      notices: current.notices.map((n) =>
        n.key === key && n.sendingUntilMs === lease
          ? { ...n, sendingUntilMs: 0, sent: !retry, deliveredTo: [...delivered] }
          : n,
      ),
    };
  });
  if (retry) return { status: 500, outcome: "retry" };
  return { status: 200, outcome: subscriptions.length ? "sent" : "no_subscribers" };
}
