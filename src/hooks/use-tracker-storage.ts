"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppStateV1 } from "@/features/accounts/types";
import { LocalStorageAdapter, STORAGE_KEY_V1, type StorageIssue } from "@/lib/storage/local-storage-adapter";
import { createDefaultAppState } from "@/lib/storage/validator";

/** Retain unsaved edits in memory until the user retries or explicitly reloads. */
export function useTrackerStorage() {
  const [adapter] = useState(() => new LocalStorageAdapter());
  const [state, setState] = useState(() => createDefaultAppState(new Date(0)));
  const stateRef = useRef(state);
  const dirty = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  const [storageIssue, setIssue] = useState<StorageIssue | null>(null);

  const replaceState = useCallback((next: AppStateV1): boolean => {
    stateRef.current = next;
    setState(next);
    const issue = adapter.save(next);
    dirty.current = issue !== null;
    setIssue(issue);
    return issue === null;
  }, [adapter]);

  const reloadFromStorage = useCallback((discard = false) => {
    if (dirty.current && !discard) {
      setIssue("conflict");
      return false;
    }
    const loaded = adapter.load();
    if (loaded.recoveredFromCorruption) {
      setIssue(loaded.unavailable ? "unavailable" : "corrupt");
      return false;
    }
    stateRef.current = loaded.state;
    setState(loaded.state);
    dirty.current = false;
    setIssue(null);
    return true;
  }, [adapter]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const readable = reloadFromStorage();
      const locale = new URLSearchParams(window.location.search).get("lang");
      const current = stateRef.current;
      if ((locale === "en" || locale === "id") && current.preferences.locale !== locale) {
        const next: AppStateV1 = { ...current, preferences: { ...current.preferences, locale } };
        if (readable) replaceState(next);
        else {
          stateRef.current = next;
          setState(next);
        }
      }
      setHydrated(true);
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY_V1 || event.key === null) reloadFromStorage();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("storage", onStorage);
    };
  }, [reloadFromStorage, replaceState]);

  useEffect(() => {
    if (hydrated) document.documentElement.lang = state.preferences.locale;
  }, [hydrated, state.preferences.locale]);

  const resolveStorage = useCallback(() => {
    if (storageIssue === "conflict" || (storageIssue === "unavailable" && !dirty.current)) {
      reloadFromStorage(true);
      return;
    }
    const issue = adapter.save(stateRef.current, storageIssue === "corrupt");
    dirty.current = issue !== null;
    setIssue(issue);
  }, [adapter, reloadFromStorage, storageIssue]);

  return { state, stateRef, hydrated, replaceState, reloadFromStorage, storageIssue, resolveStorage };
}
