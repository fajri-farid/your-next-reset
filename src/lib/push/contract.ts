import type { ProviderId } from "@/features/accounts/types";
import {
  MAX_ITEMS_PER_NOTICE,
  MAX_PUSH_NOTICES,
  PUSH_EVENT_KINDS,
  type PushEventKind,
  type PushItem,
  type PushNotice,
} from "@/features/push/engine/push-schedule";

/**
 * Request/response contract shared by the push client and the push API route handlers.
 * Every validator treats its input as untrusted JSON and returns `null` on any violation.
 */

export const PUSH_LOCALES = ["en", "id"] as const;
export type PushLocale = (typeof PUSH_LOCALES)[number];

/** Furthest accepted fire time for an uploaded notice (server publishes only the next 7 days). */
export const MAX_SCHEDULE_AHEAD_MS = 31 * 24 * 60 * 60 * 1000;
/** Maximum devices that may subscribe to the same room. */
export const MAX_SUBSCRIPTIONS_PER_ROOM = 10;
/** Maximum accepted JSON request body size for push endpoints. */
export const MAX_PUSH_BODY_BYTES = 32 * 1024;

const PROVIDERS: readonly ProviderId[] = ["claude", "chatgpt", "antigravity"];
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const BASE64URL_43 = /^[A-Za-z0-9_-]{43}$/;
const NOTICE_KEY = /^t\d{12,14}$/;
const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;

/**
 * Push service hosts accepted as subscription endpoints. Restricting hosts prevents the
 * server from being used to send requests to arbitrary URLs (SSRF).
 */
const PUSH_HOST_SUFFIXES = [
  ".push.apple.com",
  "fcm.googleapis.com",
  ".push.services.mozilla.com",
  ".notify.windows.com",
];

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface SubscribeRequest {
  roomTag: string;
  pushRoomKey: string;
  locale: PushLocale;
  subscription: PushSubscriptionInput;
}

export interface UnsubscribeRequest {
  subId: string;
  subToken: string;
}

export interface ScheduleRequest {
  roomTag: string;
  pushRoomKey: string;
  /** Epoch ms of the app state the schedule was computed from; older uploads are rejected. */
  stateUpdatedAtMs: number;
  notices: PushNotice[];
}

export interface SubscribeResponse {
  subId: string;
  subToken: string;
}

export interface ScheduleResponse {
  /** `false` when no device in this room subscribed yet, so uploaders can back off. */
  active: boolean;
  version?: number;
  /** `true` when the scheduler quota was exhausted and some notices were not queued. */
  limited?: boolean;
}

/** Payload delivered to the service worker inside an encrypted Web Push message. */
export interface PushPayload {
  v: 1;
  fireAtMs: number;
  tag: string;
  items: PushItem[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns `true` for `https://` endpoints hosted by a known Web Push service. */
export function isAllowedPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 1024) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOST_SUFFIXES.some((suffix) =>
    suffix.startsWith(".") ? host.endsWith(suffix) : host === suffix,
  );
}

function parseSubscription(raw: unknown): PushSubscriptionInput | null {
  if (!isRecord(raw) || !isAllowedPushEndpoint(raw.endpoint) || !isRecord(raw.keys)) return null;
  const { p256dh, auth } = raw.keys;
  if (typeof p256dh !== "string" || !/^[A-Za-z0-9_=-]{80,100}$/.test(p256dh)) return null;
  if (typeof auth !== "string" || !/^[A-Za-z0-9_=-]{16,32}$/.test(auth)) return null;
  return { endpoint: raw.endpoint, keys: { p256dh, auth } };
}

function parseRoomAuth(raw: Record<string, unknown>) {
  if (typeof raw.roomTag !== "string" || !BASE64URL_43.test(raw.roomTag)) return null;
  if (typeof raw.pushRoomKey !== "string" || !BASE64URL_43.test(raw.pushRoomKey)) return null;
  return { roomTag: raw.roomTag, pushRoomKey: raw.pushRoomKey };
}

/** Validates `POST /api/push/subscribe` bodies. */
export function parseSubscribeRequest(raw: unknown): SubscribeRequest | null {
  if (!isRecord(raw)) return null;
  const auth = parseRoomAuth(raw);
  const subscription = parseSubscription(raw.subscription);
  const locale = PUSH_LOCALES.find((value) => value === raw.locale);
  if (!auth || !subscription || !locale) return null;
  return { ...auth, locale, subscription };
}

/** Validates `DELETE /api/push/subscribe` bodies. */
export function parseUnsubscribeRequest(raw: unknown): UnsubscribeRequest | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.subId !== "string" || !SAFE_ID.test(raw.subId)) return null;
  if (typeof raw.subToken !== "string" || !TOKEN.test(raw.subToken)) return null;
  return { subId: raw.subId, subToken: raw.subToken };
}

function parseItem(raw: unknown): PushItem | null {
  if (!isRecord(raw)) return null;
  const kind = PUSH_EVENT_KINDS.find((value) => value === raw.kind) as PushEventKind | undefined;
  if (!kind || typeof raw.refId !== "string" || !SAFE_ID.test(raw.refId)) return null;
  const accountId =
    raw.accountId === null ? null : typeof raw.accountId === "string" && SAFE_ID.test(raw.accountId) ? raw.accountId : undefined;
  const providerId =
    raw.providerId === null ? null : PROVIDERS.find((value) => value === raw.providerId);
  if (accountId === undefined || providerId === undefined) return null;
  return { kind, refId: raw.refId, accountId, providerId };
}

function parseNotice(raw: unknown, nowMs: number): PushNotice | null {
  if (!isRecord(raw) || typeof raw.key !== "string" || !NOTICE_KEY.test(raw.key)) return null;
  const fireAtMs = raw.fireAtMs;
  if (typeof fireAtMs !== "number" || !Number.isInteger(fireAtMs)) return null;
  if (raw.key !== `t${fireAtMs}` || fireAtMs > nowMs + MAX_SCHEDULE_AHEAD_MS) return null;
  if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > MAX_ITEMS_PER_NOTICE) {
    return null;
  }
  const items = raw.items.map(parseItem);
  if (items.some((item) => item === null)) return null;
  return { key: raw.key, fireAtMs, items: items as PushItem[] };
}

/**
 * Validates `PUT /api/push/schedule` bodies. Notices already in the past are dropped
 * silently (devices may upload slightly stale schedules); any malformed notice rejects
 * the whole request.
 */
export function parseScheduleRequest(raw: unknown, now: Date): ScheduleRequest | null {
  if (!isRecord(raw)) return null;
  const auth = parseRoomAuth(raw);
  const stamp = raw.stateUpdatedAtMs;
  if (!auth || typeof stamp !== "number" || !Number.isInteger(stamp) || stamp < 0) return null;
  if (!Array.isArray(raw.notices) || raw.notices.length > MAX_PUSH_NOTICES) return null;

  const nowMs = now.getTime();
  const parsed = raw.notices.map((notice) => parseNotice(notice, nowMs));
  if (parsed.some((notice) => notice === null)) return null;
  const notices = (parsed as PushNotice[])
    .filter((notice) => notice.fireAtMs > nowMs)
    .sort((a, b) => a.fireAtMs - b.fireAtMs);
  if (new Set(notices.map((notice) => notice.key)).size !== notices.length) return null;
  return { ...auth, stateUpdatedAtMs: stamp, notices };
}

/** Validates the JSON body QStash forwards to the deliver endpoint. */
export function parseDeliverMessage(
  raw: unknown,
): { roomTag: string; key: string; version: number } | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.roomTag !== "string" || !BASE64URL_43.test(raw.roomTag)) return null;
  if (typeof raw.key !== "string" || !NOTICE_KEY.test(raw.key)) return null;
  if (typeof raw.version !== "number" || !Number.isInteger(raw.version) || raw.version < 1) {
    return null;
  }
  return { roomTag: raw.roomTag, key: raw.key, version: raw.version };
}
