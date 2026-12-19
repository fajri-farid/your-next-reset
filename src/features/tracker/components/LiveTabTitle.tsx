"use client";

import type { AccountConfig } from "@/features/accounts/types";
import { useDynamicTabTitle } from "@/features/tracker/hooks/use-dynamic-tab-title";
import { useLiveClock } from "@/features/tracker/hooks/use-live-clock";

interface LiveTabTitleProps {
  accounts: AccountConfig[];
  selectedAccountId: string | null;
}

/**
 * Isolated renderless component that keeps the browser tab title countdown updated
 * every 15 seconds without re-rendering the parent page tree.
 */
export function LiveTabTitle({
  accounts,
  selectedAccountId,
}: LiveTabTitleProps) {
  const now = useLiveClock(15_000, true);
  useDynamicTabTitle(accounts, selectedAccountId, now);
  return null;
}
