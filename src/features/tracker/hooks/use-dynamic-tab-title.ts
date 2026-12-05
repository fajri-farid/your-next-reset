"use client";

import { useEffect } from "react";
import type { AccountConfig } from "@/features/accounts/types";
import { deriveShortWindowStatus } from "@/features/tracker/engine/window-calc";
import { formatDurationShort } from "@/lib/time/format";
import { SITE_CONFIG } from "@/config/site";

export function useDynamicTabTitle(
  accounts: AccountConfig[],
  selectedAccountId: string | null,
  now: Date | null,
) {
  useEffect(() => {
    if (!now || accounts.length === 0) {
      document.title = `${SITE_CONFIG.name} — AI Quota Reset Tracker`;
      return;
    }

    const focusAccount =
      accounts.find((a) => a.id === selectedAccountId) ?? accounts[0];
    const derived = deriveShortWindowStatus(
      focusAccount.state.short,
      focusAccount.shortRule,
      now,
    );

    if (derived.status === "READY") {
      document.title = `[READY] ${focusAccount.label} · ${SITE_CONFIG.name}`;
      return;
    }

    const mins = Math.max(1, Math.ceil(derived.remainingMs / 60000));
    const compact = formatDurationShort(mins, "en");

    if (derived.status === "HIT_LIMIT") {
      document.title = `[Limit · ${compact}] ${SITE_CONFIG.name}`;
      return;
    }

    if (derived.status === "RESET_SOON") {
      document.title = `[Soon · ${compact}] ${SITE_CONFIG.name}`;
      return;
    }

    document.title = `[${compact}] ${focusAccount.label} · ${SITE_CONFIG.name}`;
  }, [accounts, selectedAccountId, now]);
}
