"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AccountConfig,
  AppStateV1,
  ProviderId,
  UserPreferences,
} from "@/features/accounts/types";
import {
  LocalStorageAdapter,
  STORAGE_KEY_V1,
} from "@/lib/storage/local-storage-adapter";
import { createDefaultAppState } from "@/lib/storage/validator";
import {
  addAccountState,
  applyPlatformResetState,
  clearWeeklyWindowState,
  deleteAccountState,
  markFreshState,
  markHitLimitState,
  quickAddPresetState,
  startShortWindowState,
  updateAccountState,
  updatePreferencesState,
  type AccountDraftInput,
  type StartWindowResult,
} from "./state-transitions";

export type { AccountDraftInput, StartWindowResult };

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

  const deleteAccount = useCallback(
    (accountId: string) => {
      persistNext(deleteAccountState(stateRef.current, accountId));
    },
    [persistNext],
  );

  const selectAccount = useCallback(
    (accountId: string) => {
      persistNext({
        ...stateRef.current,
        selectedAccountId: accountId,
      });
    },
    [persistNext],
  );

  const startShortWindow = useCallback(
    (
      accountId: string,
      startedAt: Date = new Date(),
      options: { syncWeekly?: boolean; markHitLimit?: boolean } = {},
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
      } = {},
    ) => {
      persistNext(
        applyPlatformResetState(stateRef.current, accountId, resetsAt, options),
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

  const dismissCorruptionBanner = useCallback(() => {
    setRecoveredFromCorruption(false);
  }, []);

  return {
    state,
    hydrated,
    recoveredFromCorruption,
    dismissCorruptionBanner,
    addAccount,
    quickAddPreset,
    updateAccount,
    deleteAccount,
    selectAccount,
    startShortWindow,
    applyPlatformReset,
    markHitLimit,
    markFresh,
    clearWeeklyWindow,
    updatePreferences,
  };
}
