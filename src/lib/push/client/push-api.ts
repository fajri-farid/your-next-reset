import type { PushNotice } from "@/features/push/engine/push-schedule";
import type {
  PushLocale,
  PushSubscriptionInput,
  ScheduleResponse,
  SubscribeResponse,
} from "@/lib/push/contract";
import type { PushRoomIdentity } from "./room-identity";

export type ApiOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "limited"; retryMs: number }
  | { ok: false; reason: "unavailable" | "forbidden" | "conflict" | "stale" | "error" };

async function send<T>(method: string, path: string, body: unknown): Promise<ApiOutcome<T>> {
  const fallback = typeof AbortSignal.timeout === "function" ? null : new AbortController();
  const timer = fallback ? setTimeout(() => fallback.abort(), 15_000) : undefined;
  try {
    const response = await fetch(path, {
      method,
      signal: fallback?.signal ?? AbortSignal.timeout(15_000),
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      keepalive: method === "PUT",
    });
    if (response.ok) return { ok: true, data: (await response.json()) as T };
    if (response.status === 429) {
      const seconds = Number(response.headers.get("Retry-After"));
      return { ok: false, reason: "limited", retryMs: (seconds > 0 && seconds <= 60 ? seconds : 60) * 1000 };
    }
    if (response.status === 503) return { ok: false, reason: "unavailable" };
    if (response.status === 403) return { ok: false, reason: "forbidden" };
    if (response.status === 409) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      return { ok: false, reason: payload.error === "stale_state" ? "stale" : "conflict" };
    }
    return { ok: false, reason: "error" };
  } catch {
    return { ok: false, reason: "error" };
  } finally {
    clearTimeout(timer);
  }
}

/** Registers a browser `PushSubscription` for the given push room. */
export function registerPushSubscription(input: {
  identity: PushRoomIdentity;
  locale: PushLocale;
  subscription: PushSubscriptionInput;
}) {
  return send<SubscribeResponse>("POST", "/api/push/subscribe", {
    roomTag: input.identity.roomTag,
    pushRoomKey: input.identity.pushRoomKey,
    locale: input.locale,
    subscription: input.subscription,
  });
}

/** Removes a previously registered subscription (best effort). */
export function unregisterPushSubscription(input: { subId: string; subToken: string }) {
  return send<{ ok: true }>("DELETE", "/api/push/subscribe", { subId: input.subId, subToken: input.subToken });
}

/** Uploads the room's freshly computed notification schedule. */
export function uploadPushSchedule(input: {
  identity: PushRoomIdentity;
  stateUpdatedAtMs: number;
  notices: PushNotice[];
}) {
  return send<ScheduleResponse>("PUT", "/api/push/schedule", {
    roomTag: input.identity.roomTag,
    pushRoomKey: input.identity.pushRoomKey,
    stateUpdatedAtMs: input.stateUpdatedAtMs,
    notices: input.notices,
  });
}
