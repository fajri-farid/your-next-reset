"use client";

import { useCallback } from "react";
import type { ToastInput } from "@/components/ui/ToastProvider";
import { MAX_ACCOUNTS } from "@/features/accounts/presets";
import type { AccountConfig, ProviderId } from "@/features/accounts/types";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import {
  buildQuotaUpdateToast,
  buildSmartBundleToast,
} from "@/features/tracker/utils/quota-toast";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatClockHHMM, formatWeekdayClock } from "@/lib/time/format";

interface UseAccountActionsParams {
  accounts: readonly AccountConfig[];
  locale: Locale;
  quickAddPreset: (provider: ProviderId) => AccountConfig;
  startShortWindow: (
    accountId: string,
    startedAt: Date,
    options?: {
      syncWeekly?: boolean;
      markHitLimit?: boolean;
      remainingPct?: number | null;
    },
  ) => { resetsAt: Date } | null;
  applyPlatformReset: (
    accountId: string,
    resetsAt: Date,
    options: {
      scope: "short" | "weekly";
      markHitLimit?: boolean;
      syncWeekly?: boolean;
      remainingPct?: number | null;
    },
  ) => void;
  updateWindowQuota: (
    accountId: string,
    scope: "short" | "weekly",
    remainingPct: number | null,
    options?: { clearHitLimit?: boolean },
  ) => void;
  applySmartQuotaBundle: (
    accountId: string,
    bundle: ParsedSmartQuotaPaste,
    options: { forceHitLimit?: boolean; syncWeekly?: boolean },
  ) => void;
  markHitLimit: (accountId: string) => void;
  markFresh: (accountId: string) => void;
  clearWeeklyWindow: (accountId: string) => void;
  pushToast: (toast: ToastInput) => void;
}

/**
 * Shared account timer, quota, and QuickInputDialog handlers reused across
 * both the main tracker (`/`) and Pocket (`/pocket`) views.
 */
export function useAccountActions({
  accounts,
  locale,
  quickAddPreset,
  startShortWindow,
  applyPlatformReset,
  updateWindowQuota,
  applySmartQuotaBundle,
  markHitLimit,
  markFresh,
  clearWeeklyWindow,
  pushToast,
}: UseAccountActionsParams) {
  const dict = getDictionary(locale);

  const canAddAccount = useCallback(() => {
    if (accounts.length < MAX_ACCOUNTS) return true;
    pushToast({
      variant: "limit",
      title: dict.toasts.accountLimit.replace("{count}", String(MAX_ACCOUNTS)),
    });
    return false;
  }, [accounts.length, dict.toasts.accountLimit, pushToast]);

  const handleQuickAdd = useCallback(
    (provider: ProviderId) => {
      if (!canAddAccount()) return;
      const created = quickAddPreset(provider);
      pushToast({
        variant: "ready",
        title: dict.toasts.accountAdded,
        body: created.label,
      });
    },
    [canAddAccount, dict.toasts.accountAdded, pushToast, quickAddPreset],
  );

  const handleOpenAndStart = useCallback(
    (account: AccountConfig) => {
      if (account.launcherUrl) {
        window.open(account.launcherUrl, "_blank", "noopener,noreferrer");
      }
      const result = startShortWindow(account.id, new Date());
      pushToast({
        variant: "ready",
        title: `${dict.toasts.windowStarted} · ${account.label}`,
        body: result
          ? `${dict.accountsSection.resetsAt} ${formatClockHHMM(result.resetsAt)}`
          : undefined,
      });
    },
    [
      dict.accountsSection.resetsAt,
      dict.toasts.windowStarted,
      pushToast,
      startShortWindow,
    ],
  );

  const handleHitLimit = useCallback(
    (account: AccountConfig) => {
      markHitLimit(account.id);
      pushToast({
        variant: "limit",
        title: `${dict.toasts.hitLimitMarked} · ${account.label}`,
        body: account.state.short.resetsAt
          ? `${dict.accountsSection.unlocksAt} ${formatClockHHMM(
              new Date(account.state.short.resetsAt),
            )}`
          : undefined,
      });
    },
    [
      dict.accountsSection.unlocksAt,
      dict.toasts.hitLimitMarked,
      markHitLimit,
      pushToast,
    ],
  );

  const handleMarkFresh = useCallback(
    (account: AccountConfig) => {
      markFresh(account.id);
      pushToast({
        variant: "ready",
        title: `${dict.toasts.markedFresh} · ${account.label}`,
      });
    },
    [dict.toasts.markedFresh, markFresh, pushToast],
  );

  const handleUpdateQuota = useCallback(
    (
      account: AccountConfig,
      scope: "short" | "weekly",
      remainingPct: number | null,
      options?: { clearHitLimit?: boolean },
    ) => {
      updateWindowQuota(account.id, scope, remainingPct, options);
      pushToast(buildQuotaUpdateToast({ account, scope, remainingPct, locale }));
    },
    [locale, pushToast, updateWindowQuota],
  );

  const handleUpdateQuotaById = useCallback(
    (
      accountId: string,
      scope: "short" | "weekly",
      remainingPct: number | null,
      options?: { clearHitLimit?: boolean },
    ) => {
      const account = accounts.find((a) => a.id === accountId);
      if (account) {
        handleUpdateQuota(account, scope, remainingPct, options);
      } else {
        updateWindowQuota(accountId, scope, remainingPct, options);
      }
    },
    [accounts, handleUpdateQuota, updateWindowQuota],
  );

  const handleApplySmartBundle = useCallback(
    (
      accountId: string,
      bundle: ParsedSmartQuotaPaste,
      forceHitLimit: boolean,
    ) => {
      applySmartQuotaBundle(accountId, bundle, {
        forceHitLimit,
        syncWeekly: true,
      });
      const account = accounts.find((a) => a.id === accountId);
      pushToast(
        buildSmartBundleToast({ account, bundle, forceHitLimit, locale }),
      );
    },
    [accounts, applySmartQuotaBundle, locale, pushToast],
  );

  const handleStartFromTime = useCallback(
    (
      accountId: string,
      startedAt: Date,
      hitLimit: boolean,
      remainingPct?: number | null,
    ) => {
      const result = startShortWindow(accountId, startedAt, {
        syncWeekly: true,
        markHitLimit: hitLimit,
        remainingPct,
      });
      const account = accounts.find((a) => a.id === accountId);
      pushToast({
        variant: hitLimit || remainingPct === 0 ? "limit" : "ready",
        title: `${dict.toasts.resetUpdated}${account ? ` · ${account.label}` : ""}`,
        body: result
          ? `${dict.accountsSection.resetsAt} ${formatClockHHMM(result.resetsAt)}${
              typeof remainingPct === "number"
                ? ` · ${remainingPct}% ${dict.quota.leftSuffix}`
                : ""
            }`
          : undefined,
      });
    },
    [
      accounts,
      dict.accountsSection.resetsAt,
      dict.quota.leftSuffix,
      dict.toasts.resetUpdated,
      pushToast,
      startShortWindow,
    ],
  );

  const handleApplyPlatformReset = useCallback(
    (
      accountId: string,
      resetsAt: Date,
      scope: "short" | "weekly",
      hitLimit: boolean,
      remainingPct?: number | null,
    ) => {
      applyPlatformReset(accountId, resetsAt, {
        scope,
        markHitLimit: hitLimit,
        syncWeekly: true,
        remainingPct,
      });
      const account = accounts.find((a) => a.id === accountId);
      const formattedReset =
        scope === "weekly"
          ? formatWeekdayClock(resetsAt, locale)
          : formatClockHHMM(resetsAt);
      pushToast({
        variant: hitLimit || remainingPct === 0 ? "limit" : "ready",
        title: `${dict.toasts.resetUpdated}${account ? ` · ${account.label}` : ""}`,
        body: `${dict.accountsSection.resetsAt} ${formattedReset}${
          typeof remainingPct === "number"
            ? ` · ${remainingPct}% ${dict.quota.leftSuffix}`
            : ""
        }`,
      });
    },
    [
      accounts,
      applyPlatformReset,
      dict.accountsSection.resetsAt,
      dict.quota.leftSuffix,
      dict.toasts.resetUpdated,
      locale,
      pushToast,
    ],
  );

  const handleClearWeekly = useCallback(
    (accountId: string) => {
      clearWeeklyWindow(accountId);
      pushToast({ variant: "info", title: dict.toasts.weeklyCleared });
    },
    [clearWeeklyWindow, dict.toasts.weeklyCleared, pushToast],
  );

  return {
    canAddAccount,
    handleQuickAdd,
    handleOpenAndStart,
    handleHitLimit,
    handleMarkFresh,
    handleUpdateQuota,
    handleUpdateQuotaById,
    handleApplySmartBundle,
    handleStartFromTime,
    handleApplyPlatformReset,
    handleClearWeekly,
  };
}
