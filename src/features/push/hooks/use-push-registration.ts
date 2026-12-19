"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import {
  detectPushSupport,
  registerAppServiceWorker,
  type PushSupport,
} from "@/lib/notifications/service-worker";
import { getVapidPublicKey, isPushClientConfigured } from "@/lib/push/client/config";
import {
  clearPushRenewalContext,
  writePushRenewalContext,
} from "@/lib/push/client/label-mirror";
import { registerPushSubscription, unregisterPushSubscription } from "@/lib/push/client/push-api";
import {
  clearPushRegistration,
  loadPushRegistration,
  savePushRegistration,
  type PushRegistration,
} from "@/lib/push/client/registration-store";
import type { PushRoomIdentity } from "@/lib/push/client/room-identity";
import { base64UrlToBytes, bytesToBase64Url } from "@/lib/sync/crypto";

export type PushEnableOutcome = "enabled" | "needs-install" | "denied" | "unavailable" | "error";

type RegisterResult = { ok: true; registration: PushRegistration } | { ok: false; unavailable: boolean };

/** Subscribes the browser (reusing an existing subscription) and registers it server-side. */
async function registerOnServer(
  identity: PushRoomIdentity,
  locale: Locale,
  previous: PushRegistration | null,
): Promise<RegisterResult> {
  const worker = await registerAppServiceWorker();
  const appKey = base64UrlToBytes(getVapidPublicKey());
  if (!worker || !appKey) return { ok: false, unavailable: false };

  let existing = await worker.pushManager.getSubscription();
  const key = existing?.options?.applicationServerKey;
  if (existing && key && bytesToBase64Url(new Uint8Array(key)) !== getVapidPublicKey()) {
    // A browser subscription is bound to the previous VAPID key.
    await existing.unsubscribe();
    existing = null;
  }
  const subscription = existing ??
    (await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appKey.buffer.slice(0) as ArrayBuffer,
    }));
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return { ok: false, unavailable: false };

  const result = await registerPushSubscription({
    identity,
    locale,
    subscription: { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } },
  });
  if (!result.ok) return { ok: false, unavailable: result.reason === "unavailable" };

  const registration: PushRegistration = {
    ...result.data,
    registeredAtMs: Date.now(),
    roomTag: identity.roomTag,
    endpoint: json.endpoint,
  };
  savePushRegistration(registration);
  void writePushRenewalContext({
    v: 1,
    roomTag: identity.roomTag,
    pushRoomKey: identity.pushRoomKey,
    locale,
    vapidPublicKey: getVapidPublicKey(),
    subId: registration.subId,
    subToken: registration.subToken,
  });
  if (previous && (previous.roomTag !== registration.roomTag || previous.endpoint !== registration.endpoint)) {
    await unregisterPushSubscription(previous);
  }
  return { ok: true, registration };
}

/**
 * Manages this device's background push subscription: capability detection, opt-in from a
 * user gesture, opt-out, and silent recovery when the browser rotated the subscription or
 * the device joined/left a Live Sync room since registering.
 */
export function usePushRegistration(input: {
  identity: PushRoomIdentity | null;
  hydrated: boolean;
  locale: Locale;
}) {
  const { identity, hydrated, locale } = input;
  const configured = isPushClientConfigured();
  const [support, setSupport] = useState<PushSupport>("unsupported");
  const [registration, setRegistration] = useState<PushRegistration | null>(null);
  const [serverUnavailable, setServerUnavailable] = useState(false);
  const localeRef = useRef(locale);

  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  useEffect(() => {
    if (!configured) return;
    const frame = requestAnimationFrame(() => {
      const detected = detectPushSupport();
      setSupport(detected);
      if (detected === "supported") setRegistration(loadPushRegistration());
    });
    return () => cancelAnimationFrame(frame);
  }, [configured]);

  // Recovery: keep the stored registration aligned with the live browser subscription and room.
  useEffect(() => {
    if (support !== "supported" || !identity || !hydrated) return;
    const stored = loadPushRegistration();
    if (!stored) return;
    let cancelled = false;
    void (async () => {
      if (Notification.permission !== "granted") {
        await unregisterPushSubscription(stored);
        clearPushRegistration();
        void clearPushRenewalContext();
        if (!cancelled) setRegistration(null);
        return;
      }
      const worker = await registerAppServiceWorker();
      const live = await worker?.pushManager.getSubscription();
      if (cancelled) return;
      // Renew idle subscriptions before maintenance can prune them.
      const age = Date.now() - stored.registeredAtMs;
      const key = live?.options?.applicationServerKey;
      const keyMatches = !key || bytesToBase64Url(new Uint8Array(key)) === getVapidPublicKey();
      if (keyMatches && live?.endpoint === stored.endpoint && stored.roomTag === identity.roomTag &&
          age >= 0 && age < 86_400_000) return;
      const result = await registerOnServer(identity, localeRef.current, stored);
      if (cancelled) return;
      if (result.ok) setRegistration(result.registration);
      else if (result.unavailable) setServerUnavailable(true);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hydrated, identity, support]);

  /** Must be called directly from a click handler: iOS only shows the prompt for a user gesture. */
  const enable = useCallback(async (): Promise<PushEnableOutcome> => {
    if (support === "needs-install") return "needs-install";
    if (support !== "supported" || !identity) return "unavailable";
    try {
      const permission = Notification.permission === "default"
        ? await Notification.requestPermission() : Notification.permission;
      if (permission !== "granted") return "denied";
      const result = await registerOnServer(identity, localeRef.current, loadPushRegistration());
      if (result.ok) {
        setRegistration(result.registration);
        return "enabled";
      }
      if (result.unavailable) {
        setServerUnavailable(true);
        return "unavailable";
      }
      return "error";
    } catch {
      return "error";
    }
  }, [identity, support]);

  const disable = useCallback(async (): Promise<void> => {
    const stored = loadPushRegistration() ?? registration;
    clearPushRegistration();
    void clearPushRenewalContext();
    setRegistration(null);
    if (stored) await unregisterPushSubscription(stored);
    const worker = await registerAppServiceWorker();
    await (await worker?.pushManager.getSubscription())?.unsubscribe().catch(() => false);
  }, [registration]);

  return {
    configured,
    support,
    serverUnavailable,
    subId: registration?.subId,
    active: registration !== null && registration.roomTag === identity?.roomTag,
    enable,
    disable,
  };
}
