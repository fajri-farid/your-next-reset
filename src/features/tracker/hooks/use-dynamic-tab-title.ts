"use client";

import { useEffect } from "react";
import type {
  AccountConfig,
  GlobalResetEvent,
} from "@/features/accounts/types";
import { formatDynamicTabTitle } from "@/features/tracker/engine/tab-alert-state";

/**
 * Keeps `document.title` synchronized with the focused account's effective next reset
 * (normal timer, global reset, or banked/voucher reset).
 */
export function useDynamicTabTitle(
  accounts: AccountConfig[],
  selectedAccountId: string | null,
  globalResets: readonly GlobalResetEvent[] | undefined,
  now: Date | null,
) {
  useEffect(() => {
    document.title = formatDynamicTabTitle({
      accounts,
      selectedAccountId,
      globalResets,
      now,
    });
  }, [accounts, selectedAccountId, globalResets, now]);
}
