"use client";

import type {
  AccountConfig,
  GlobalResetEvent,
  SavedSayHiPlanRecord,
} from "@/features/accounts/types";
import {
  evaluateBrowserAlerts,
  type AccountAlertSnapshot,
} from "@/features/tracker/engine/tab-alert-state";
import { getDictionary, type Locale } from "@/lib/i18n";
import { showAppNotification } from "@/lib/notifications/service-worker";
import { formatClockHHMM } from "@/lib/time/format";
import { useCallback, useEffect, useRef, useState } from "react";

const NOTIF_STORAGE_KEY = "yournextreset:browser-notif:v1";
const INTERNAL_POLL_MS = 5_000;

export type NotificationToggleOutcome =
  | "enabled"
  | "disabled"
  | "denied"
  | "unsupported";

function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/**
 * Opt-in in-tab notifications that alert users when an active or cooldown quota window
 * transitions to `READY`, reaches an earlier scheduled global/bonus reset, or enters
 * `RESET_SOON` while the page is open.
 *
 * Notifications are posted through the service worker so they also appear on iOS
 * home-screen apps and Android. Pass `suppressed` while background push alerts are
 * active on this device to avoid showing the same alert twice.
 */
export function useBrowserNotifications(
  accounts: AccountConfig[],
  globalResets: readonly GlobalResetEvent[] | undefined,
  sayHiPlans: readonly SavedSayHiPlanRecord[] | undefined,
  now: Date | null,
  locale: Locale,
  suppressed = false,
) {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [internalNow, setInternalNow] = useState<Date | null>(null);
  const prevSnapshotsRef = useRef<Map<string, AccountAlertSnapshot>>(new Map());
  const prevNowMsRef = useRef<number | null>(null);
  const seededRef = useRef(false);

  // When callers omit a parent 1-second clock, run a lightweight 5s check only while enabled.
  useEffect(() => {
    if (now !== null || !enabled) return;
    const tick = () => setInternalNow(new Date());
    tick();
    const id = setInterval(tick, INTERNAL_POLL_MS);
    return () => clearInterval(id);
  }, [enabled, now]);

  const activeNow = now ?? internalNow;

  useEffect(() => {
    const canNotify = isNotificationSupported();
    const frame = requestAnimationFrame(() => {
      setSupported(canNotify);
      if (!canNotify) return;
      try {
        const saved = window.localStorage.getItem(NOTIF_STORAGE_KEY) === "1";
        setEnabled(saved && window.Notification.permission === "granted");
      } catch {
        setEnabled(false);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const toggleNotifications =
    useCallback(async (): Promise<NotificationToggleOutcome> => {
      if (!isNotificationSupported()) {
        return "unsupported";
      }

      if (enabled) {
        setEnabled(false);
        try {
          window.localStorage.setItem(NOTIF_STORAGE_KEY, "0");
        } catch {
          // Ignore storage errors in private browsing modes.
        }
        return "disabled";
      }

      let permission = window.Notification.permission;
      if (permission === "default") {
        try {
          permission = await window.Notification.requestPermission();
        } catch {
          return "unsupported";
        }
      }

      if (permission !== "granted") {
        setEnabled(false);
        return "denied";
      }

      setEnabled(true);
      try {
        window.localStorage.setItem(NOTIF_STORAGE_KEY, "1");
      } catch {
        // Ignore storage errors in private browsing modes.
      }
      return "enabled";
    }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      // Reset tracking when alerts are turned off so re-enabling never replays stale events.
      seededRef.current = false;
      prevNowMsRef.current = null;
      prevSnapshotsRef.current.clear();
      return;
    }
    if (!activeNow || !isNotificationSupported()) {
      return;
    }
    if (window.Notification.permission !== "granted") {
      return;
    }

    const { nextSnapshots, alerts, evaluatedAtMs } = evaluateBrowserAlerts({
      accounts,
      globalResets,
      sayHiPlans,
      previous: prevSnapshotsRef.current,
      previousNowMs: prevNowMsRef.current,
      seeded: seededRef.current,
      now: activeNow,
    });

    // Always advance snapshots even while suppressed so re-enabling never replays old alerts.
    prevSnapshotsRef.current = nextSnapshots;
    prevNowMsRef.current = evaluatedAtMs;
    seededRef.current = true;

    if (suppressed || alerts.length === 0) {
      return;
    }

    const dict = getDictionary(locale).reminders;
    for (const alert of alerts) {
      if (alert.kind === "ready") {
        void showAppNotification(`${alert.accountLabel} ${dict.notifReadyTitle}`, {
          body: dict.notifReadyBody,
          tag: `nextreset-ready-${alert.accountId}`,
        });
      } else if (alert.kind === "soon") {
        const resetClock = formatClockHHMM(alert.resetsAt);
        void showAppNotification(`${alert.accountLabel} ${dict.notifSoonTitle}`, {
          body: `${dict.notifSoonBodyPrefix} ${resetClock}`,
          tag: `nextreset-soon-${alert.accountId}`,
        });
      } else {
        void showAppNotification(`${dict.eventPingPrefix} ${alert.accountLabel}`, {
          body: dict.notifSayHiBody,
          tag: `nextreset-say-hi-${alert.accountId}-${alert.pingAt.getTime()}`,
        });
      }
    }
  }, [accounts, globalResets, sayHiPlans, activeNow, enabled, locale, suppressed]);

  return {
    supported,
    enabled,
    toggleNotifications,
  };
}
