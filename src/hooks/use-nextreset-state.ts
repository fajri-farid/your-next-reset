"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AccountConfig,
  AccountWorkMode,
  AppStateV1,
  ProviderId,
  UserPreferences,
} from "@/features/accounts/types";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import {
  LocalStorageAdapter,
  STORAGE_KEY_V1,
} from "@/lib/storage/local-storage-adapter";
import { createDefaultAppState } from "@/lib/storage/validator";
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
  markBonusResetUsedState,
  markFreshState,
  markHitLimitState,
  quickAddPresetState,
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
  const adapterRef = useRef<LocalStorageAdapter | null>(null);
  const [state, setState] = useState<AppStateV1>(() =>
    createDefaultAppState(new Date(0)),
  );
  const stateRef = useRef<AppStateV1>(state);
  const [hydrated, setHydrated] = useState(false);
  const [recoveredFromCorruption, setRecoveredFromCorruption] = useState(false);

  useEffect(() => {
    const adapter = new LocalStorageAdapter();
    adapterRef.current = adapter;

    const frame = requestAnimationFrame(() => {
      const loaded = adapter.load();
      const params = new URLSearchParams(window.location.search);
      const langParam = params.get("lang");
      if (
        (langParam === "id" || langParam === "en") &&
        loaded.state.preferences.locale !== langParam
      ) {
        loaded.state.preferences.locale = langParam;
        adapter.save(loaded.state);
      }

      stateRef.current = loaded.state;
      setState(loaded.state);
      setRecoveredFromCorruption(loaded.recoveredFromCorruption);
      setHydrated(true);
    });

    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY_V1) return;
      const synced = adapter.load();
      stateRef.current = synced.state;
      setState(synced.state);
    };

    window.addEventListener("storage", onStorage);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = state.preferences.locale;
  }, [hydrated, state.preferences.locale]);

  const persistNext = useCallback((nextBase: AppStateV1) => {
    const next: AppStateV1 = {
      ...nextBase,
      updatedAt: new Date().toISOString(),
    };
    stateRef.current = next;
    adapterRef.current?.save(next);
    setState(next);
  }, []);

  const addAccount = useCallback(
    (draft: AccountDraftInput): AccountConfig => {
      const { next, account } = addAccountState(stateRef.current, draft);
      persistNext(next);
      return account;
    },
    [persistNext],
  );

  const quickAddPreset = useCallback(
    (provider: ProviderId): AccountConfig => {
      const { next, account } = quickAddPresetState(stateRef.current, provider);
      persistNext(next);
      return account;
    },
    [persistNext],
  );

  const updateAccount = useCallback(
    (accountId: string, draft: AccountDraftInput) => {
      persistNext(updateAccountState(stateRef.current, accountId, draft));
    },
    [persistNext],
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
    [persistNext],
  );

  const deleteAccount = useCallback(
    (accountId: string) => {
      persistNext(deleteAccountState(stateRef.current, accountId));
    },
    [persistNext],
  );

  const selectAccount = useCallback((accountId: string) => {
    // Keep selected card preference local without bumping `updatedAt` so switching
    // views never triggers unnecessary cloud writes or shifts another device's active tab.
    const next: AppStateV1 = {
      ...stateRef.current,
      selectedAccountId: accountId,
    };
    stateRef.current = next;
    adapterRef.current?.save(next);
    setState(next);
  }, []);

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
    [persistNext],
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
    [persistNext],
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
    [persistNext],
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
    [persistNext],
  );

  const markHitLimit = useCallback(
    (accountId: string) => {
      persistNext(markHitLimitState(stateRef.current, accountId));
    },
    [persistNext],
  );

  const markFresh = useCallback(
    (accountId: string) => {
      persistNext(markFreshState(stateRef.current, accountId));
    },
    [persistNext],
  );

  const clearWeeklyWindow = useCallback(
    (accountId: string) => {
      persistNext(clearWeeklyWindowState(stateRef.current, accountId));
    },
    [persistNext],
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      persistNext(updatePreferencesState(stateRef.current, patch));
    },
    [persistNext],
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
    [persistNext],
  );

  const deleteGlobalReset = useCallback(
    (eventId: string) => {
      persistNext(deleteGlobalResetState(stateRef.current, eventId));
    },
    [persistNext],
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
    [persistNext],
  );

  const markBonusResetUsed = useCallback(
    (accountId: string, bonusId: string) => {
      persistNext(markBonusResetUsedState(stateRef.current, accountId, bonusId));
    },
    [persistNext],
  );

  const deleteAccountBonusReset = useCallback(
    (accountId: string, bonusId: string) => {
      persistNext(
        deleteAccountBonusResetState(stateRef.current, accountId, bonusId),
      );
    },
    [persistNext],
  );

  const replaceState = useCallback((incoming: AppStateV1) => {
    stateRef.current = incoming;
    adapterRef.current?.save(incoming);
    setState(incoming);
  }, []);

  const reloadFromStorage = useCallback(() => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    const loaded = adapter.load();
    stateRef.current = loaded.state;
    setState(loaded.state);
  }, []);

  const dismissCorruptionBanner = useCallback(() => {
    setRecoveredFromCorruption(false);
  }, []);

  return {
    state,
    hydrated,
    recoveredFromCorruption,
    dismissCorruptionBanner,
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
  };
}
