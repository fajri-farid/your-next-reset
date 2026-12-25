"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AccountConfig,
  AppStateV1,
  ProviderId,
  UserPreferences,
} from "@/features/accounts/types";
import { createDemoAppState } from "@/features/tracker/engine/demo-state";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import type { Locale } from "@/lib/i18n";
import type { SavedSayHiPlan } from "@/lib/storage/say-hi-plan-adapter";
import {
  addAccountBonusResetState,
  addAccountState,
  addGlobalResetState,
  applyPlatformResetState,
  applySmartQuotaBundleState,
  clearWeeklyWindowState,
  deleteAccountBonusResetState,
  deleteAccountState,
  deleteGlobalResetState,
  deleteSayHiPlanState,
  markBonusResetUsedState,
  markFreshState,
  markHitLimitState,
  pruneExpiredSayHiPlansState,
  quickAddPresetState,
  saveSayHiPlanState,
  startShortWindowState,
  updateAccountState,
  updatePreferencesState,
  updateWindowQuotaState,
  type AccountBonusResetDraftInput,
  type AccountDraftInput,
  type GlobalResetDraftInput,
  type StartWindowResult,
} from "./state-transitions";

function clearDemoQueryParam() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("demo")) return;
    url.searchParams.delete("demo");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  } catch {
    // Ignore history API restrictions in embedded frames.
  }
}

/**
 * Pure in-memory sandbox controller for interactive Demo Mode.
 *
 * Guarantees zero writes to `localStorage`, Live Sync, or Web Push so first-time
 * visitors (or returning users via `?demo=1`) can freely test every action without
 * overwriting real device data.
 */
export function useDemoSandbox(options: {
  hydrated: boolean;
  initialLocale: Locale;
}) {
  const { hydrated, initialLocale } = options;
  const [demoState, setDemoState] = useState<AppStateV1 | null>(null);
  const demoRef = useRef<AppStateV1 | null>(null);
  const urlCheckedRef = useRef(false);

  const commitDemo = useCallback((next: AppStateV1 | null) => {
    const stamped = next ? { ...next, updatedAt: new Date().toISOString() } : null;
    demoRef.current = stamped;
    setDemoState(stamped);
  }, []);

  const enterDemo = useCallback(
    (locale: Locale = initialLocale) => {
      commitDemo(createDemoAppState(new Date(), locale));
    },
    [commitDemo, initialLocale],
  );

  const resetDemo = useCallback(() => {
    const locale = demoRef.current?.preferences.locale ?? initialLocale;
    commitDemo(createDemoAppState(new Date(), locale));
  }, [commitDemo, initialLocale]);

  const exitDemo = useCallback(() => {
    clearDemoQueryParam();
    commitDemo(null);
  }, [commitDemo]);

  // Support shareable `/?demo=1` and `/pocket?demo=1` links without mutating stored data.
  useEffect(() => {
    if (!hydrated || urlCheckedRef.current) return;
    urlCheckedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") {
      const frame = requestAnimationFrame(() => {
        enterDemo(initialLocale);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [enterDemo, hydrated, initialLocale]);

  const addAccount = useCallback(
    (draft: AccountDraftInput): AccountConfig => {
      const current = demoRef.current ?? createDemoAppState(new Date(), initialLocale);
      const { next, account } = addAccountState(current, draft);
      commitDemo(next);
      return account;
    },
    [commitDemo, initialLocale],
  );

  const quickAddPreset = useCallback(
    (provider: ProviderId): AccountConfig => {
      const current = demoRef.current ?? createDemoAppState(new Date(), initialLocale);
      const { next, account } = quickAddPresetState(current, provider);
      commitDemo(next);
      return account;
    },
    [commitDemo, initialLocale],
  );

  const updateAccount = useCallback(
    (accountId: string, draft: AccountDraftInput) => {
      if (!demoRef.current) return;
      commitDemo(updateAccountState(demoRef.current, accountId, draft));
    },
    [commitDemo],
  );

  const deleteAccount = useCallback(
    (accountId: string) => {
      if (!demoRef.current) return;
      commitDemo(deleteAccountState(demoRef.current, accountId));
    },
    [commitDemo],
  );

  const selectAccount = useCallback((accountId: string) => {
    if (!demoRef.current) return;
    const next = { ...demoRef.current, selectedAccountId: accountId };
    demoRef.current = next;
    setDemoState(next);
  }, []);

  const startShortWindow = useCallback(
    (
      accountId: string,
      startedAt: Date = new Date(),
      opts: {
        syncWeekly?: boolean;
        markHitLimit?: boolean;
        remainingPct?: number | null;
      } = {},
    ): StartWindowResult | null => {
      if (!demoRef.current) return null;
      const { next, result } = startShortWindowState(
        demoRef.current,
        accountId,
        startedAt,
        opts,
      );
      commitDemo(next);
      return result;
    },
    [commitDemo],
  );

  const applyPlatformReset = useCallback(
    (
      accountId: string,
      resetsAt: Date,
      opts: {
        scope?: "short" | "weekly";
        markHitLimit?: boolean;
        syncWeekly?: boolean;
        remainingPct?: number | null;
      } = {},
    ) => {
      if (!demoRef.current) return;
      commitDemo(applyPlatformResetState(demoRef.current, accountId, resetsAt, opts));
    },
    [commitDemo],
  );

  const updateWindowQuota = useCallback(
    (
      accountId: string,
      scope: "short" | "weekly",
      remainingPct: number | null,
      opts?: { clearHitLimit?: boolean },
    ) => {
      if (!demoRef.current) return;
      commitDemo(
        updateWindowQuotaState(demoRef.current, accountId, scope, remainingPct, opts),
      );
    },
    [commitDemo],
  );

  const applySmartQuotaBundle = useCallback(
    (
      accountId: string,
      bundle: ParsedSmartQuotaPaste,
      opts: { forceHitLimit?: boolean; syncWeekly?: boolean } = {},
    ) => {
      if (!demoRef.current) return;
      commitDemo(applySmartQuotaBundleState(demoRef.current, accountId, bundle, opts));
    },
    [commitDemo],
  );

  const markHitLimit = useCallback(
    (accountId: string) => {
      if (!demoRef.current) return;
      commitDemo(markHitLimitState(demoRef.current, accountId));
    },
    [commitDemo],
  );

  const markFresh = useCallback(
    (accountId: string) => {
      if (!demoRef.current) return;
      commitDemo(markFreshState(demoRef.current, accountId));
    },
    [commitDemo],
  );

  const clearWeeklyWindow = useCallback(
    (accountId: string) => {
      if (!demoRef.current) return;
      commitDemo(clearWeeklyWindowState(demoRef.current, accountId));
    },
    [commitDemo],
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      if (!demoRef.current) return;
      commitDemo(updatePreferencesState(demoRef.current, patch));
    },
    [commitDemo],
  );

  const addGlobalReset = useCallback(
    (draft: GlobalResetDraftInput) => {
      if (!demoRef.current) return { event: null, limitReached: false };
      const { next, event, limitReached } = addGlobalResetState(demoRef.current, draft);
      if (event) commitDemo(next);
      return { event, limitReached };
    },
    [commitDemo],
  );

  const deleteGlobalReset = useCallback(
    (eventId: string) => {
      if (!demoRef.current) return;
      commitDemo(deleteGlobalResetState(demoRef.current, eventId));
    },
    [commitDemo],
  );

  const addAccountBonusReset = useCallback(
    (accountId: string, draft: AccountBonusResetDraftInput) => {
      if (!demoRef.current) return { entry: null, limitReached: false };
      const { next, entry, limitReached } = addAccountBonusResetState(
        demoRef.current,
        accountId,
        draft,
      );
      if (entry) commitDemo(next);
      return { entry, limitReached };
    },
    [commitDemo],
  );

  const markBonusResetUsed = useCallback(
    (accountId: string, bonusId: string) => {
      if (!demoRef.current) return;
      commitDemo(markBonusResetUsedState(demoRef.current, accountId, bonusId));
    },
    [commitDemo],
  );

  const deleteAccountBonusReset = useCallback(
    (accountId: string, bonusId: string) => {
      if (!demoRef.current) return;
      commitDemo(deleteAccountBonusResetState(demoRef.current, accountId, bonusId));
    },
    [commitDemo],
  );

  const saveSayHiPlan = useCallback(
    (plan: SavedSayHiPlan) => {
      if (!demoRef.current) {
        return { saved: null, limitReached: false, storageError: false };
      }
      const { next, saved, limitReached } = saveSayHiPlanState(
        demoRef.current,
        plan,
        new Date(),
      );
      if (saved) commitDemo(next);
      return { saved, limitReached, storageError: false };
    },
    [commitDemo],
  );

  const deleteSayHiPlan = useCallback(
    (planId: string) => {
      if (!demoRef.current) return false;
      commitDemo(deleteSayHiPlanState(demoRef.current, planId, new Date()));
      return true;
    },
    [commitDemo],
  );

  const pruneExpiredSayHiPlans = useCallback(() => {
    if (!demoRef.current) return false;
    const { next, changed } = pruneExpiredSayHiPlansState(demoRef.current, new Date());
    if (changed) commitDemo(next);
    return changed;
  }, [commitDemo]);

  return {
    isDemoMode: demoState !== null,
    demoState,
    enterDemo,
    resetDemo,
    exitDemo,
    addAccount,
    quickAddPreset,
    updateAccount,
    deleteAccount,
    selectAccount,
    startShortWindow,
    applyPlatformReset,
    updateWindowQuota,
    applySmartQuotaBundle,
    markHitLimit,
    markFresh,
    clearWeeklyWindow,
    updatePreferences,
    addGlobalReset,
    deleteGlobalReset,
    addAccountBonusReset,
    markBonusResetUsed,
    deleteAccountBonusReset,
    saveSayHiPlan,
    deleteSayHiPlan,
    pruneExpiredSayHiPlans,
  };
}
