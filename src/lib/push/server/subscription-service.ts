import {
  MAX_SUBSCRIPTIONS_PER_ROOM,
  type SubscribeRequest,
  type SubscribeResponse,
  type UnsubscribeRequest,
} from "@/lib/push/contract";
import { randomToken, safeEqual, sha256Base64Url } from "./hash";
import type { PushRepository } from "./types";

export interface ServiceResult<T = unknown> {
  status: number;
  body: T | { error: string };
}

/** Verifies that the caller knows the room's `pushRoomKey` without storing the key itself. */
export function verifyRoomKey(authHash: string, pushRoomKey: string): boolean {
  return safeEqual(authHash, sha256Base64Url(pushRoomKey));
}

/**
 * Registers a device push subscription in a room.
 *
 * - The first subscriber creates the room and pins its `authHash`; later callers must match it.
 * - Re-subscribing with the same endpoint replaces the previous record instead of duplicating it.
 * - Only a hash of the returned `subToken` is stored.
 */
export async function subscribeDevice(
  repo: PushRepository,
  input: SubscribeRequest,
  nowMs: number,
): Promise<ServiceResult<SubscribeResponse>> {
  const authHash = sha256Base64Url(input.pushRoomKey);
  const room = await repo.getOrCreateRoom(input.roomTag, authHash, nowMs);
  if (!safeEqual(room.authHash, authHash)) {
    return { status: 403, body: { error: "room_key_mismatch" } };
  }

  const subId = `sub_${randomToken(12)}`;
  const subToken = randomToken(32);
  const saved = await repo.replaceSubscription({
    subId,
    roomTag: input.roomTag,
    endpoint: input.subscription.endpoint,
    keys: input.subscription.keys,
    tokenHash: sha256Base64Url(subToken),
    locale: input.locale,
    createdAtMs: nowMs,
    lastSeenAtMs: nowMs,
  }, MAX_SUBSCRIPTIONS_PER_ROOM);
  if (!saved) return { status: 409, body: { error: "room_full" } };
  return { status: 200, body: { subId, subToken } };
}

/** Removes a subscription when the caller proves ownership with its `subToken`. */
export async function unsubscribeDevice(
  repo: PushRepository,
  input: UnsubscribeRequest,
): Promise<ServiceResult<{ ok: true }>> {
  const record = await repo.getSubscription(input.subId);
  // Unknown ids answer like success so callers cannot probe which ids exist.
  if (!record) return { status: 200, body: { ok: true } };
  if (!safeEqual(record.tokenHash, sha256Base64Url(input.subToken))) {
    return { status: 403, body: { error: "token_mismatch" } };
  }
  await repo.deleteSubscription(input.subId);
  return { status: 200, body: { ok: true } };
}
