import type { AppStateV1 } from "@/features/accounts/types";
import { generateSyncCredentials } from "./crypto";
import { isFirebaseSyncConfigured } from "./firebase-client";
import {
  fetchEncryptedRoom,
  subscribeToEncryptedRoom,
  writeEncryptedRoom,
} from "./firestore-room";
import type { LiveSyncDeps } from "./live-sync-types";
import {
  clearWindowPairingHash,
  parsePairingInput,
  readPairingFromWindowHash,
} from "./pairing-link";
import { hasUnsyncedPayloadChanges } from "./reconcile";
import {
  clearSyncSession,
  loadSyncSession,
  saveSyncSession,
  updateSyncSessionCheckpoint,
} from "./session-storage";
import type { SyncSession, SyncTimestamps } from "./types";

/** Coalesces rapid multi-field edits (e.g. 5h + Hit Limit) into one Firestore write. */
export const PUSH_DEBOUNCE_MS = 1200;
/** Gives the focused tab priority to push and broadcast its checkpoint before sibling windows. */
export const UNFOCUSED_TAB_EXTRA_DEBOUNCE_MS = 800;
/** Keeps stream warm during quick alt-tabs (< 60s), then pauses idle background streams. */
export const BACKGROUND_PAUSE_DELAY_MS = 60_000;
/** Wall-clock threshold after which waking a mobile/desktop tab re-verifies cloud state first. */
export const WAKE_RECONCILE_THRESHOLD_MS = 5_000;
/** Brief delay before surfacing the `syncing` badge on background auto-pushes. */
export const SYNCING_INDICATOR_DELAY_MS = 280;

/** Returns `true` when running in a browser environment that currently reports offline. */
export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}

/**
 * Resolves the authoritative cloud epoch timestamp in ms from a room fetch result,
 * falling back to the decrypted state's `updatedAt` or current wall-clock time.
 */
export function resolveCloudTimestampMs(
  fetchedUpdatedAtMs: number | null,
  state: AppStateV1 | null,
  nowMs: number,
): number {
  if (typeof fetchedUpdatedAtMs === "number" && Number.isFinite(fetchedUpdatedAtMs)) {
    return fetchedUpdatedAtMs;
  }
  const parsed = state ? Date.parse(state.updatedAt) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : nowMs;
}

/** Builds display timestamps from persisted session checkpoint fields. */
export function buildSyncTimestamps(
  session: SyncSession | null,
  fallbackCloudUpdatedAt = false,
): SyncTimestamps {
  if (!session) return { lastSentAt: null, lastSyncedAt: null };
  const syncedMs =
    session.lastSyncedAtMs ??
    (fallbackCloudUpdatedAt ? session.lastCloudUpdatedAtMs : null);
  return {
    lastSentAt: session.lastPushedAtMs ? new Date(session.lastPushedAtMs) : null,
    lastSyncedAt: syncedMs ? new Date(syncedMs) : null,
  };
}

/**
 * Unified check for whether this browser currently holds local edits not yet confirmed
 * synced to the room. Used consistently across realtime, auto-pull, Pocket, and two-way sync.
 */
export function hasPendingLocalEdits(params: {
  localState: AppStateV1;
  session: SyncSession;
  inMemoryLastSyncedFingerprint: string | null;
  needsRetryPush: boolean;
  autoPushBlockedByConflict: boolean;
  hadPendingTimer?: boolean;
}): boolean {
  return (
    Boolean(params.hadPendingTimer) ||
    params.needsRetryPush ||
    params.autoPushBlockedByConflict ||
    hasUnsyncedPayloadChanges({
      localState: params.localState,
      session: params.session,
      inMemoryLastSyncedFingerprint: params.inMemoryLastSyncedFingerprint,
    })
  );
}

/**
 * Stable identity key for a Firestore room stream. Excludes checkpoint metadata
 * (`lastSyncedAtMs`, `lastSyncedCloudIv`, etc.) so checkpoint writes never tear down `onSnapshot`.
 */
export function getStreamIdentityKey(session: SyncSession | null): string | null {
  if (!session) return null;
  return `${session.roomId}:${session.secretKey}:${session.deviceId}`;
}

/** Creates the production dependency bundle backed by browser APIs and Firebase Firestore. */
export function createDefaultLiveSyncDeps(): LiveSyncDeps {
  return {
    isConfigured: isFirebaseSyncConfigured,
    generateCredentials: generateSyncCredentials,
    fetchRoom: fetchEncryptedRoom,
    writeRoom: writeEncryptedRoom,
    subscribeRoom: subscribeToEncryptedRoom,
    parsePairingInput,
    readPairingHash: readPairingFromWindowHash,
    clearPairingHash: clearWindowPairingHash,
    loadSession: loadSyncSession,
    saveSession: saveSyncSession,
    updateSessionCheckpoint: updateSyncSessionCheckpoint,
    clearSession: clearSyncSession,
    now: () => Date.now(),
    isOffline: isBrowserOffline,
    isDocumentHidden: () =>
      typeof document !== "undefined" && document.visibilityState === "hidden",
    isDocumentFocused: () =>
      typeof document === "undefined" ||
      (document.visibilityState === "visible" &&
        typeof document.hasFocus === "function" &&
        document.hasFocus()),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (id) => clearTimeout(id),
  };
}
