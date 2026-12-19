import type { PushNotice } from "@/features/push/engine/push-schedule";
import type { PushLocale, PushPayload, PushSubscriptionInput } from "@/lib/push/contract";

/** A scheduled notice as stored server-side, with delivery bookkeeping. */
export interface StoredNotice extends PushNotice {
  published: boolean;
  sent: boolean;
  sendingUntilMs?: number;
  deliveredTo?: string[];
  messageId: string | null;
}

/**
 * Room-level schedule shared by every subscribed device of the same sync room.
 * Never contains account labels or sync secrets.
 */
export interface PushRoomRecord {
  /** SHA-256 of the device-derived `pushRoomKey`; proves room membership. */
  authHash: string;
  /** Cross-instance budget for schedule mutations, stored in the same transaction. */
  scheduleBudget?: { minute: number; count: number };
  scheduleVersion: number;
  stateUpdatedAtMs: number;
  fingerprint: string;
  notices: StoredNotice[];
  updatedAtMs: number;
}

export interface PushSubscriptionRecord {
  subId: string;
  roomTag: string;
  endpoint: string;
  keys: PushSubscriptionInput["keys"];
  tokenHash: string;
  locale: PushLocale;
  createdAtMs: number;
  lastSeenAtMs: number;
}

/** Storage port implemented by Firestore in production and by in-memory fakes in tests. */
export interface PushRepository {
  getRoom(roomTag: string): Promise<PushRoomRecord | null>;
  /** Creates the room when missing and returns the stored record either way (transactional). */
  getOrCreateRoom(roomTag: string, authHash: string, nowMs: number): Promise<PushRoomRecord>;
  /** Transactional read-modify-write. Returning `null` from `mutate` leaves the room unchanged. */
  updateRoom(
    roomTag: string,
    mutate: (current: PushRoomRecord) => PushRoomRecord | null,
  ): Promise<PushRoomRecord | null>;
  deleteIdleRoom(roomTag: string, beforeMs: number): Promise<boolean>;
  /** Lists up to `limit` rooms in deterministic document-id order, optionally starting after `afterRoomTag`. */
  listRooms(
    limit: number,
    afterRoomTag?: string,
  ): Promise<Array<{ roomTag: string; room: PushRoomRecord }>>;

  /** Resume daily scans after the last fully processed page. */
  readMaintenanceCursor(): Promise<string | undefined>;
  saveMaintenanceCursor(roomTag: string | null): Promise<void>;

  listRoomSubscriptions(roomTag: string, limit?: 1): Promise<PushSubscriptionRecord[]>;
  getSubscription(subId: string): Promise<PushSubscriptionRecord | null>;
  replaceSubscription(record: PushSubscriptionRecord, limit: number): Promise<boolean>;
  deleteSubscription(subId: string): Promise<void>;
  touchSubscription(subId: string, nowMs: number): Promise<void>;
  /** Deletes up to `limit` subscriptions not seen since `beforeMs`; returns the count. */
  deleteStaleSubscriptions(beforeMs: number, limit: number): Promise<number>;
  /** Deletes up to `limit` Live Sync rooms whose `expiresAt` passed; returns the count. */
  deleteExpiredSyncRooms(before: Date, limit: number): Promise<number>;
}

/** Scheduling port implemented by QStash. */
export interface PushScheduler {
  /** Queues one delayed delivery per notice. Returns message ids keyed by notice key. */
  publish(input: {
    roomTag: string;
    version: number;
    notices: readonly PushNotice[];
  }): Promise<{ messageIds: Record<string, string>; limited: boolean }>;
  /** Best-effort cancellation; failures are ignored because delivery re-checks the version. */
  cancel(messageIds: readonly string[]): Promise<void>;
}

export type PushSendOutcome = "sent" | "gone" | "failed";

/** Web Push transport port. */
export interface PushSender {
  send(
    subscription: PushSubscriptionRecord,
    payload: PushPayload,
    options: { ttlSeconds: number; topic: string },
  ): Promise<PushSendOutcome>;
}
