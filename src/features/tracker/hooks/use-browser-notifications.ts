"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AccountConfig,
  DerivedWindowStatus,
} from "@/features/accounts/types";
import { deriveShortWindowStatus } from "@/features/tracker/engine/window-calc";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatClockHHMM } from "@/lib/time/format";

const NOTIF_STORAGE_KEY = "yournextreset:browser-notif:v1";

export type NotificationToggleOutcome =
  | "enabled"
  | "disabled"
  | "denied"
  | "unsupported";

function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/**
 * Opt-in desktop browser notifications that alert users when an active or cooldown
 * quota window transitions to `READY` or enters `RESET_SOON` while the tab is open.
 */
export function useBrowserNotifications(
  accounts: AccountConfig[],
  now: Date | null,
  locale: Locale,
) {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const prevStatusRef = useRef<Map<string, DerivedWindowStatus>>(new Map());
  const seededRef = useRef(false);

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
    if (!now || !enabled || !isNotificationSupported()) {
      return;
    }
    if (window.Notification.permission !== "granted") {
      return;
    }

    const dict = getDictionary(locale).reminders;
    const nextMap = new Map<string, DerivedWindowStatus>();

    for (const account of accounts) {
      const derived = deriveShortWindowStatus(
        account.state.short,
        account.shortRule,
        now,
      );
      nextMap.set(account.id, derived.status);

      if (!seededRef.current) continue;
      const prevStatus = prevStatusRef.current.get(account.id);
      if (!prevStatus || prevStatus === derived.status) continue;

      if (derived.status === "READY") {
        new window.Notification(`${account.label} ${dict.notifReadyTitle}`, {
          body: dict.notifReadyBody,
          tag: `nextreset-ready-${account.id}`,
        });
      } else if (prevStatus === "ACTIVE" && derived.status === "RESET_SOON") {
        const resetClock = derived.resetsAt
          ? formatClockHHMM(derived.resetsAt)
          : "";
        new window.Notification(`${account.label} ${dict.notifSoonTitle}`, {
          body: resetClock
            ? `${dict.notifSoonBodyPrefix} ${resetClock}`
            : dict.notifSoonTitle,
          tag: `nextreset-soon-${account.id}`,
        });
      }
    }

    prevStatusRef.current = nextMap;
    seededRef.current = true;
  }, [accounts, enabled, locale, now]);

  return {
    supported,
    enabled,
    toggleNotifications,
  };
}
