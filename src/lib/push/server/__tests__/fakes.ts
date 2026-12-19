import type { PushNotice } from "@/features/push/engine/push-schedule";
import type {
  PushRepository,
  PushRoomRecord,
  PushScheduler,
  PushSendOutcome,
  PushSender,
  PushSubscriptionRecord,
} from "../types";

/** In-memory `PushRepository` for deterministic service tests. */
export function createMemoryRepo() {
  const rooms = new Map<string, PushRoomRecord>();
  const subs = new Map<string, PushSubscriptionRecord>();
  const syncRoomsExpired = { count: 0 };

  let checkpoint: string | undefined;
  const repo: PushRepository = {
    async getRoom(tag) {
      return rooms.get(tag) ?? null;
    },
    async getOrCreateRoom(tag, authHash, nowMs) {
      const existing = rooms.get(tag);
      if (existing) return existing;
      const created: PushRoomRecord = {
        authHash,
        scheduleVersion: 0,
        stateUpdatedAtMs: 0,
        fingerprint: "",
        notices: [],
        updatedAtMs: nowMs,
      };
      rooms.set(tag, created);
      return created;
    },
    async updateRoom(tag, mutate) {
      const current = rooms.get(tag);
      if (!current) return null;
      const next = mutate(structuredClone(current));
      if (!next) return null;
      rooms.set(tag, next);
      return next;
    },
    async deleteIdleRoom(tag, beforeMs) {
      if ((rooms.get(tag)?.updatedAtMs ?? Infinity) >= beforeMs) return false;
      if ([...subs.values()].some((sub) => sub.roomTag === tag)) return false;
      return rooms.delete(tag);
    },
    async readMaintenanceCursor() {
      return checkpoint;
    },
    async saveMaintenanceCursor(tag) {
      checkpoint = tag ?? undefined;
    },
    async listRooms(limit, afterRoomTag) {
      const sorted = [...rooms.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      const filtered = afterRoomTag
        ? sorted.filter(([roomTag]) => roomTag > afterRoomTag)
        : sorted;
      return filtered.slice(0, limit).map(([roomTag, room]) => ({ roomTag, room }));
    },
    async listRoomSubscriptions(tag, limit) {
      return [...subs.values()].filter((sub) => sub.roomTag === tag).slice(0, limit);
    },
    async getSubscription(id) {
      return subs.get(id) ?? null;
    },
    async replaceSubscription(record, limit) {
      const room = [...subs.values()].filter((s) => s.roomTag === record.roomTag);
      const matches = room.filter((s) => s.endpoint === record.endpoint);
      if (room.length - matches.length >= limit) return false;
      for (const match of matches) subs.delete(match.subId);
      subs.set(record.subId, record);
      return true;
    },
    async deleteSubscription(id) {
      subs.delete(id);
    },
    async touchSubscription(id, nowMs) {
      const sub = subs.get(id);
      if (sub) subs.set(id, { ...sub, lastSeenAtMs: nowMs });
    },
    async deleteStaleSubscriptions(beforeMs, limit) {
      const stale = [...subs.values()].filter((sub) => sub.lastSeenAtMs < beforeMs).slice(0, limit);
      stale.forEach((sub) => subs.delete(sub.subId));
      return stale.length;
    },
    async deleteExpiredSyncRooms() {
      syncRoomsExpired.count += 1;
      return 2;
    },
  };
  return { repo, rooms, subs, syncRoomsExpired };
}

/** Recording `PushScheduler` that assigns sequential message ids. */
export function createFakeScheduler(options: { limited?: boolean } = {}) {
  const published: Array<{ roomTag: string; version: number; keys: string[] }> = [];
  const cancelled: string[] = [];
  let counter = 0;
  const scheduler: PushScheduler = {
    async publish({ roomTag, version, notices }: { roomTag: string; version: number; notices: readonly PushNotice[] }) {
      if (options.limited) return { messageIds: {}, limited: true };
      published.push({ roomTag, version, keys: notices.map((n) => n.key) });
      const messageIds: Record<string, string> = {};
      for (const notice of notices) messageIds[notice.key] = `msg_${++counter}`;
      return { messageIds, limited: false };
    },
    async cancel(ids) {
      cancelled.push(...ids);
    },
  };
  return { scheduler, published, cancelled };
}

/** `PushSender` returning scripted outcomes per endpoint. */
export function createFakeSender(outcomes: Record<string, PushSendOutcome> = {}) {
  const sent: Array<{ endpoint: string; tag: string; ttl: number }> = [];
  const sender: PushSender = {
    async send(subscription, payload, options) {
      sent.push({ endpoint: subscription.endpoint, tag: payload.tag, ttl: options.ttlSeconds });
      return outcomes[subscription.endpoint] ?? "sent";
    },
  };
  return { sender, sent };
}
