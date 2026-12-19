import type { AppStateV1 } from "@/features/accounts/types";
import type { StorageAdapter, StorageLoadResult } from "./adapter";
import { createDefaultAppState, validateAndNormalizeState } from "./validator";

export type StorageIssue = "unavailable" | "corrupt" | "conflict";

export const STORAGE_KEY_V1 = "yournextreset:state:v1";
const LEGACY_STORAGE_KEY_V1 = "nextreset:state:v1";

/**
 * Browser `localStorage` implementation of `StorageAdapter`.
 * Falls back to the legacy key on first read so existing local browser data migrates seamlessly.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private readonly key: string;
  private snapshot: string | null | undefined;
  private unreadable = false;

  constructor(key: string = STORAGE_KEY_V1) {
    this.key = key;
  }

  private readRaw(): string | null {
    return window.localStorage.getItem(this.key) ??
      (this.key === STORAGE_KEY_V1 ? window.localStorage.getItem(LEGACY_STORAGE_KEY_V1) : null);
  }

  load(): StorageLoadResult {
    if (typeof window === "undefined") {
      return {
        state: createDefaultAppState(),
        recoveredFromCorruption: false,
      };
    }

    try {
      const raw = this.readRaw();
      const loaded = validateAndNormalizeState(raw);
      this.snapshot = raw;
      this.unreadable = loaded.recoveredFromCorruption;
      return loaded;
    } catch {
      return {
        state: createDefaultAppState(),
        recoveredFromCorruption: true,
        unavailable: true,
      };
    }
  }

  /** Refuse stale tab writes and preserve unreadable data for explicit recovery. */
  save(state: AppStateV1, replaceUnreadable = false): StorageIssue | null {
    if (typeof window === "undefined") return "unavailable";
    try {
      const current = this.readRaw();
      if (this.snapshot === undefined && current !== null) return "conflict";
      if (this.snapshot !== undefined && current !== this.snapshot) return "conflict";
      if (this.unreadable && !replaceUnreadable) return "corrupt";
      const raw = JSON.stringify(state);
      window.localStorage.setItem(this.key, raw);
      this.snapshot = raw;
      this.unreadable = false;
      return null;
    } catch {
      return "unavailable";
    }
  }

  /** Merge a changelog locale change into the latest saved account list. */
  savePreferences(
    patch: Partial<AppStateV1["preferences"]>,
    updatedAt = new Date().toISOString(),
  ): StorageIssue | null {
    const loaded = this.load();
    if (loaded.recoveredFromCorruption) return this.unreadable ? "corrupt" : "unavailable";
    return this.save({
      ...loaded.state,
      preferences: { ...loaded.state.preferences, ...patch },
      updatedAt,
    });
  }

  clear(): void {
    if (typeof window === "undefined") return;
    try {
      // Remove the fallback first so a later load cannot resurrect cleared data.
      if (this.key === STORAGE_KEY_V1) {
        window.localStorage.removeItem(LEGACY_STORAGE_KEY_V1);
      }
      window.localStorage.removeItem(this.key);
      this.snapshot = null;
      this.unreadable = false;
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
