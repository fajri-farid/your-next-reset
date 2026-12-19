"use client";

import type {
  AccountConfig,
  DerivedWindowStatus,
} from "@/features/accounts/types";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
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
 * transitions to `READY` or enters `RESET_SOON` while the page is open.
 *
 * Notifications are posted through the service worker so they also appear on iOS
 * home-screen apps and Android. Pass `suppressed` while background push alerts are
 * active on this device to avoid showing the same alert twice.
 */
export function useBrowserNotifications(
  accounts: AccountConfig[],
  now: Date | null,
  locale: Locale,
  suppressed = false,
) {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [internalNow, setInternalNow] = useState<Date | null>(null);
  const prevStatusRef = useRef<Map<string, DerivedWindowStatus>>(new Map());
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
    if (!activeNow || !enabled || !isNotificationSupported()) {
      return;
    }
    if (window.Notification.permission !== "granted") {
      return;
    }

    const dict = getDictionary(locale).reminders;
    const nextMap = new Map<string, DerivedWindowStatus>();

    for (const account of accounts) {
      const derived = deriveAccountAvailability(account, undefined, activeNow);
      nextMap.set(account.id, derived.status);

      if (!seededRef.current) continue;
      const prevStatus = prevStatusRef.current.get(account.id);
      if (!prevStatus || prevStatus === derived.status) continue;

      // Still track transitions while suppressed so re-enabling never replays old alerts.
      if (suppressed) continue;

      if (derived.status === "READY") {
        void showAppNotification(`${account.label} ${dict.notifReadyTitle}`, {
          body: dict.notifReadyBody,
          tag: `nextreset-ready-${account.id}`,
        });
      } else if (prevStatus === "ACTIVE" && derived.status === "RESET_SOON") {
        const resetClock = derived.shortDerived.resetsAt
          ? formatClockHHMM(derived.shortDerived.resetsAt)
          : "";
        void showAppNotification(`${account.label} ${dict.notifSoonTitle}`, {
          body: resetClock
            ? `${dict.notifSoonBodyPrefix} ${resetClock}`
            : dict.notifSoonTitle,
          tag: `nextreset-soon-${account.id}`,
        });
      }
    }

    prevStatusRef.current = nextMap;
    seededRef.current = true;
  }, [accounts, activeNow, enabled, locale, suppressed]);

  return {
    supported,
    enabled,
    toggleNotifications,
  };
}
