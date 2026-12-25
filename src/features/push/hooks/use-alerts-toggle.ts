"use client";

import type { ToastInput } from "@/components/ui/ToastProvider";
import type { AppStateV1 } from "@/features/accounts/types";
import { useBrowserNotifications } from "@/features/tracker/hooks/use-browser-notifications";
import { getDictionary } from "@/lib/i18n";
import { isPushClientConfigured } from "@/lib/push/client/config";
import type { SyncSession } from "@/lib/sync/types";
import { useCallback, useRef } from "react";
import { usePushRegistration } from "./use-push-registration";
import { usePushRoomIdentity } from "./use-push-room-identity";
import { usePushScheduleSync } from "./use-push-schedule-sync";

/**
 * Single "Alerts" switch for the tracker.
 *
 * When background push is available it subscribes this device so alerts arrive even
 * while the app is closed, and keeps in-tab alerts as a fallback (suppressed while push
 * is active to avoid duplicates). Elsewhere it falls back to in-tab alerts only.
 */
export function useAlertsToggle(input: {
  state: AppStateV1;
  hydrated: boolean;
  now?: Date | null;
  session: SyncSession | null;
  pushToast: (toast: ToastInput) => void;
}) {
  const { state, hydrated, now = null, session, pushToast } = input;
  const syncSecretKey = session?.secretKey ?? null;
  const locale = state.preferences.locale;
  const dict = getDictionary(locale);
  const enablingRef = useRef(false);
  const limitedShownRef = useRef(false);

  const identity = usePushRoomIdentity(
    syncSecretKey,
    hydrated && isPushClientConfigured(),
  );
  const push = usePushRegistration({ identity, hydrated, locale });
  const backgroundCapable =
    push.configured &&
    push.support !== "unsupported" &&
    !push.serverUnavailable;

  const handleLimited = useCallback(() => {
    enablingRef.current = false;
    if (limitedShownRef.current) return;
    limitedShownRef.current = true;
    pushToast({
      variant: "limit",
      title: dict.push.limitedToast,
      body: dict.push.limitedToastBody,
    });
  }, [dict.push.limitedToast, dict.push.limitedToastBody, pushToast]);

  const handleScheduled = useCallback(() => {
    limitedShownRef.current = false;
    if (!enablingRef.current) return;
    enablingRef.current = false;
    pushToast({ variant: "ready", title: dict.push.enabledToast, body: dict.push.enabledToastBody });
  }, [dict.push.enabledToast, dict.push.enabledToastBody, pushToast]);

  const healthy = usePushScheduleSync({
    onScheduled: handleScheduled,
    state,
    hydrated,
    identity,
    deviceSubscribed: push.active,
    session,
    subId: push.subId,
    onLimited: handleLimited,
  });

  const browser = useBrowserNotifications(
    state.accounts,
    state.globalResets,
    state.sayHiPlans,
    now,
    locale,
    push.active && healthy,
  );

  const toggleBrowserOnly = useCallback(async () => {
    const outcome = await browser.toggleNotifications();
    if (outcome === "enabled")
      pushToast({ variant: "ready", title: dict.reminders.notifEnabledToast });
    else if (outcome === "disabled")
      pushToast({ variant: "info", title: dict.reminders.notifDisabledToast });
    else if (outcome === "denied")
      pushToast({ variant: "limit", title: dict.reminders.notifDeniedToast });
    else
      pushToast({
        variant: "info",
        title: dict.reminders.notifUnsupportedToast,
      });
  }, [browser, dict, pushToast]);

  const toggle = useCallback(async () => {
    if (!backgroundCapable && !push.active) {
      await toggleBrowserOnly();
      return;
    }
    if (push.active) {
      enablingRef.current = false;
      await push.disable();
      if (browser.enabled) await browser.toggleNotifications();
      pushToast({ variant: "info", title: dict.push.disabledToast });
      return;
    }

    // `enable()` requests permission first, so it must run before any other await here.
    const outcome = await push.enable();
    if (outcome === "enabled") {
      if (!browser.enabled) await browser.toggleNotifications();
      enablingRef.current = true;
    } else if (outcome === "needs-install") {
      pushToast({
        variant: "info",
        title: dict.push.installToast,
        body: dict.push.installToastBody,
      });
    } else if (outcome === "denied") {
      pushToast({ variant: "limit", title: dict.reminders.notifDeniedToast });
    } else {
      if (!browser.enabled) await browser.toggleNotifications();
      pushToast({
        variant: "info",
        title: dict.push.errorToast,
        body: dict.push.errorToastBody,
      });
    }
  }, [backgroundCapable, browser, dict, push, pushToast, toggleBrowserOnly]);

  // A second tap during a permission prompt must not register another device.
  const toggling = useRef(false);
  const handleToggle = useCallback(async () => {
    if (toggling.current) return;
    toggling.current = true;
    try {
      await toggle();
    } finally {
      toggling.current = false;
    }
  }, [toggle]);

  return {
    alertsEnabled: push.active || browser.enabled,
    backgroundActive: push.active && healthy,
    handleToggle,
  };
}
