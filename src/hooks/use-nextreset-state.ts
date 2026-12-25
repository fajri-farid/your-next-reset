"use client";

import { useCallback, useEffect, useRef } from "react";
import type {
  AccountConfig,
  AccountWorkMode,
  AppStateV1,
  ProviderId,
  UserPreferences,
} from "@/features/accounts/types";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import {
  LocalSayHiPlanAdapter,
  type SavedSayHiPlan,
} from "@/lib/storage/say-hi-plan-adapter";
import { useTrackerStorage } from "./use-tracker-storage";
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
  mergeLegacySayHiPlansState,
  pruneExpiredSayHiPlansState,
  quickAddPresetState,
  saveSayHiPlanState,
  startShortWindowState,
  updateAccountState,
  updateAccountStrategyState,
  updatePreferencesState,
  updateWindowQuotaState,
  type AccountBonusResetDraftInput,
  type AccountDraftInput,
  type GlobalResetDraftInput,
  type StartWindowResult,
} from "./state-transitions";

export type {
  AccountBonusResetDraftInput,
  AccountDraftInput,
  GlobalResetDraftInput,
  StartWindowResult,
};

/**
 * React state & `LocalStorageAdapter` controller for the YourNextReset tracker.
 *
 * Uses a deterministic epoch state during SSR/prerender to prevent hydration mismatches,
 * hydrates saved browser state on mount, and syncs updates across open tabs via `storage`.
 */
export function useNextResetState() {
  const { state, stateRef, hydrated, replaceState, reloadFromStorage, storageIssue, resolveStorage } =
    useTrackerStorage();

  const persistNext = useCallback((nextBase: AppStateV1): boolean => {
    return replaceState({ ...nextBase, updatedAt: new Date().toISOString() });
  }, [replaceState]);

  const migratedLegacyPlansRef = useRef(false);
  useEffect(() => {
    if (!hydrated || storageIssue || migratedLegacyPlansRef.current) return;
    migratedLegacyPlansRef.current = true;
    // One-time upgrade: move legacy per-key Say Hi plans into AppStateV1 so they join Live Sync & Backup.
    const legacyAdapter = new LocalSayHiPlanAdapter();
    const legacyPlans = legacyAdapter.pruneExpired(new Date());
    if (!legacyPlans || legacyPlans.length === 0) return;
    const { next, migratedIds } = mergeLegacySayHiPlansState(
      stateRef.current,
      legacyPlans,
      new Date(),
    );
    if (migratedIds.length === 0) return;
    if (persistNext(next)) {
      for (const id of migratedIds) {
        legacyAdapter.remove(id);
      }
    }
  }, [hydrated, persistNext, stateRef, storageIssue]);

  const addAccount = useCallback(
    (draft: AccountDraftInput): AccountConfig => {
      const { next, account } = addAccountState(stateRef.current, draft);
      persistNext(next);
      return account;
    },
    [persistNext, stateRef],
  );

  const quickAddPreset = useCallback(
    (provider: ProviderId): AccountConfig => {
      const { next, account } = quickAddPresetState(stateRef.current, provider);
      persistNext(next);
      return account;
    },
    [persistNext, stateRef],
  );

  const updateAccount = useCallback(
    (accountId: string, draft: AccountDraftInput) => {
      persistNext(updateAccountState(stateRef.current, accountId, draft));
    },
    [persistNext, stateRef],
  );

  const updateAccountStrategy = useCallback(
    (
      accountId: string,
      patch: { workMode?: AccountWorkMode; poolName?: string | null },
    ) => {
      persistNext(
        updateAccountStrategyState(stateRef.current, accountId, patch),
      );
    },
    [persistNext, stateRef],
  );

  const deleteAccount = useCallback(
    (accountId: string) => {
      persistNext(deleteAccountState(stateRef.current, accountId));
    },
    [persistNext, stateRef],
  );

  const selectAccount = useCallback((accountId: string) => {
    // Keep selected card preference local without bumping `updatedAt` so switching
    // views never triggers unnecessary cloud writes or shifts another device's active tab.
    const next: AppStateV1 = {
      ...stateRef.current,
      selectedAccountId: accountId,
    };
    replaceState(next);
  }, [replaceState, stateRef]);

  const startShortWindow = useCallback(
    (
      accountId: string,
      startedAt: Date = new Date(),
      options: {
        syncWeekly?: boolean;
        markHitLimit?: boolean;
        remainingPct?: number | null;
      } = {},
    ): StartWindowResult | null => {
      const { next, result } = startShortWindowState(
        stateRef.current,
        accountId,
        startedAt,
        options,
      );
      persistNext(next);
      return result;
    },
    [persistNext, stateRef],
  );

  const applyPlatformReset = useCallback(
    (
      accountId: string,
      resetsAt: Date,
      options: {
        scope?: "short" | "weekly";
        markHitLimit?: boolean;
        syncWeekly?: boolean;
        remainingPct?: number | null;
      } = {},
    ) => {
      persistNext(
        applyPlatformResetState(stateRef.current, accountId, resetsAt, options),
      );
    },
    [persistNext, stateRef],
  );

  const updateWindowQuota = useCallback(
    (
      accountId: string,
      scope: "short" | "weekly",
      remainingPct: number | null,
      options?: { clearHitLimit?: boolean },
    ) => {
      persistNext(
        updateWindowQuotaState(
          stateRef.current,
          accountId,
          scope,
          remainingPct,
          options,
        ),
      );
    },
    [persistNext, stateRef],
  );

  const applySmartQuotaBundle = useCallback(
    (
      accountId: string,
      bundle: ParsedSmartQuotaPaste,
      options: { forceHitLimit?: boolean; syncWeekly?: boolean } = {},
    ) => {
      persistNext(
        applySmartQuotaBundleState(stateRef.current, accountId, bundle, options),
      );
    },
    [persistNext, stateRef],
  );

  const markHitLimit = useCallback(
    (accountId: string) => {
      persistNext(markHitLimitState(stateRef.current, accountId));
    },
    [persistNext, stateRef],
  );

  const markFresh = useCallback(
    (accountId: string) => {
      persistNext(markFreshState(stateRef.current, accountId));
    },
    [persistNext, stateRef],
  );

  const clearWeeklyWindow = useCallback(
    (accountId: string) => {
      persistNext(clearWeeklyWindowState(stateRef.current, accountId));
    },
    [persistNext, stateRef],
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      persistNext(updatePreferencesState(stateRef.current, patch));
    },
    [persistNext, stateRef],
  );

  const addGlobalReset = useCallback(
    (draft: GlobalResetDraftInput) => {
      const { next, event, limitReached } = addGlobalResetState(
        stateRef.current,
        draft,
      );
      if (event) {
        persistNext(next);
      }
      return { event, limitReached };
    },
    [persistNext, stateRef],
  );

  const deleteGlobalReset = useCallback(
    (eventId: string) => {
      persistNext(deleteGlobalResetState(stateRef.current, eventId));
    },
    [persistNext, stateRef],
  );

  const addAccountBonusReset = useCallback(
    (accountId: string, draft: AccountBonusResetDraftInput) => {
      const { next, entry, limitReached } = addAccountBonusResetState(
        stateRef.current,
        accountId,
        draft,
      );
      if (entry) {
        persistNext(next);
      }
      return { entry, limitReached };
    },
    [persistNext, stateRef],
  );

  const markBonusResetUsed = useCallback(
    (accountId: string, bonusId: string) => {
      persistNext(markBonusResetUsedState(stateRef.current, accountId, bonusId));
    },
    [persistNext, stateRef],
  );

  const deleteAccountBonusReset = useCallback(
    (accountId: string, bonusId: string) => {
      persistNext(
        deleteAccountBonusResetState(stateRef.current, accountId, bonusId),
      );
    },
    [persistNext, stateRef],
  );

  const saveSayHiPlan = useCallback(
    (plan: SavedSayHiPlan) => {
      const { next, saved, limitReached } = saveSayHiPlanState(
        stateRef.current,
        plan,
        new Date(),
      );
      if (saved) {
        const persisted = persistNext(next);
        return { saved: persisted ? saved : null, limitReached: false, storageError: !persisted };
      }
      return { saved: null, limitReached, storageError: false };
    },
    [persistNext, stateRef],
  );

  const deleteSayHiPlan = useCallback(
    (planId: string) => {
      return persistNext(deleteSayHiPlanState(stateRef.current, planId, new Date()));
    },
    [persistNext, stateRef],
  );

  const pruneExpiredSayHiPlans = useCallback(() => {
    const { next, changed } = pruneExpiredSayHiPlansState(
      stateRef.current,
      new Date(),
    );
    if (!changed) return false;
    return persistNext(next);
  }, [persistNext, stateRef]);

  return {
    state,
    hydrated,
    storageIssue,
    resolveStorage,
    replaceState,
    reloadFromStorage,
    addAccount,
    quickAddPreset,
    updateAccount,
    updateAccountStrategy,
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
