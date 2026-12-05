import type { AppStateV1 } from "@/features/accounts/types";
import type { StorageAdapter, StorageLoadResult } from "./adapter";
import { createDefaultAppState, validateAndNormalizeState } from "./validator";

export const STORAGE_KEY_V1 = "yournextreset:state:v1";
const LEGACY_STORAGE_KEY_V1 = "nextreset:state:v1";

/**
 * Browser `localStorage` implementation of `StorageAdapter`.
 * Falls back to the legacy key on first read so existing local browser data migrates seamlessly.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private readonly key: string;

  constructor(key: string = STORAGE_KEY_V1) {
    this.key = key;
  }

  load(): StorageLoadResult {
    if (typeof window === "undefined") {
      return {
        state: createDefaultAppState(),
        recoveredFromCorruption: false,
      };
    }

    try {
      const primary = window.localStorage.getItem(this.key);
      if (primary !== null) {
        return validateAndNormalizeState(primary);
      }
      if (this.key === STORAGE_KEY_V1) {
        const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY_V1);
        if (legacy !== null) {
          return validateAndNormalizeState(legacy);
        }
      }
      return validateAndNormalizeState(null);
    } catch {
      return {
        state: createDefaultAppState(),
        recoveredFromCorruption: true,
      };
    }
  }

  save(state: AppStateV1): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(this.key, JSON.stringify(state));
    } catch {
      // Ignore quota / private browsing write errors gracefully.
    }
  }

  clear(): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(this.key);
    } catch {
      // Ignore storage errors gracefully.
    }
  }
}

/** Deterministic in-memory `StorageAdapter` used in unit tests. */
export class InMemoryStorageAdapter implements StorageAdapter {
  private raw: string | null = null;

  constructor(initialRaw: string | null = null) {
    this.raw = initialRaw;
  }

  load(): StorageLoadResult {
    return validateAndNormalizeState(this.raw);
  }

  save(state: AppStateV1): void {
    this.raw = JSON.stringify(state);
  }

  clear(): void {
    this.raw = null;
  }
}
