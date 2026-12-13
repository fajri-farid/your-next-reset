"use client";

import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { AppStateV1 } from "@/features/accounts/types";
import { subscribeToEncryptedRoom } from "@/lib/sync/firestore-room";
import { computeSyncedPayloadFingerprint } from "@/lib/sync/reconcile";
import {
  loadSyncSession,
  SYNC_SESSION_STORAGE_KEY,
} from "@/lib/sync/session-storage";
import type {
  SyncActivity,
  SyncSession,
  SyncStatus,
  SyncTimestamps,
} from "@/lib/sync/types";

/** Coalesces rapid multi-field edits (e.g. 5h + Hit Limit) into one Firestore write. */
const PUSH_DEBOUNCE_MS = 1200;
/** Gives the focused tab priority to push and broadcast its checkpoint before sibling windows. */
const UNFOCUSED_TAB_EXTRA_DEBOUNCE_MS = 800;
/** Keeps stream warm during quick alt-tabs (< 60s), then pauses idle background streams. */
const BACKGROUND_PAUSE_DELAY_MS = 60_000;
/** Wall-clock threshold after which waking a mobile/desktop tab re-verifies cloud state first. */
const WAKE_RECONCILE_THRESHOLD_MS = 5_000;

export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}

export interface LiveSyncLifecycleParams {
  configured: boolean;
  hydrated: boolean;
  state: AppStateV1;
  session: SyncSession | null;
  streamPaused: boolean;
  reconnectToken: number;
  cloudReadyVersion: number;
  stateRef: MutableRefObject<AppStateV1>;
  sessionRef: MutableRefObject<SyncSession | null>;
  cloudVerifiedRef: MutableRefObject<boolean>;
  autoPushBlockedByConflictRef: MutableRefObject<boolean>;
  lastAppliedRemoteUpdatedAtRef: MutableRefObject<string | null>;
  lastPushedUpdatedAtRef: MutableRefObject<string | null>;
  lastSyncedFingerprintRef: MutableRefObject<string | null>;
  lastAppliedRemoteAtMsRef: MutableRefObject<number | null>;
  lastAppliedCloudIvRef: MutableRefObject<string | null>;
  needsRetryPushRef: MutableRefObject<boolean>;
  listenerDeadRef: MutableRefObject<boolean>;
  pendingPushTimerRef: MutableRefObject<number | null>;
  backgroundPauseTimerRef: MutableRefObject<number | null>;
  setSession: Dispatch<SetStateAction<SyncSession | null>>;
  setStatus: Dispatch<SetStateAction<SyncStatus>>;
  setSyncActivity: Dispatch<SetStateAction<SyncActivity | null>>;
  setSyncTimestamps: Dispatch<SetStateAction<SyncTimestamps>>;
  setStreamPaused: Dispatch<SetStateAction<boolean>>;
  setReconnectToken: Dispatch<SetStateAction<number>>;
  applyRemoteSnapshot: (
    activeSession: SyncSession,
    remoteState: AppStateV1,
    remoteUpdatedAtMs: number,
    remoteIv: string | null,
    source: "realtime",
  ) => "applied" | "up_to_date" | "kept_local";
  reconcileWithCloud: (activeSession: SyncSession) => Promise<void>;
  pushStateToRoom: (
    activeSession: SyncSession,
    targetState: AppStateV1,
    options: { showSyncingImmediately: boolean; forceWrite?: boolean },
  ) => Promise<unknown>;
  flushVerifiedPendingPush: () => void;
}

/**
 * Manages browser lifecycle effects for `useLiveSync`:
 * - Synchronizes `SyncSession` checkpoints across open tabs / floating `/pocket` windows.
 * - Subscribes to Firestore `onSnapshot` while active.
 * - Debounces local pushes strictly AFTER initial/wake cloud verification completes,
 *   and flushes pending pushes on SPA route unmounts (`/` <-> `/pocket`).
 * - Detects wall-clock sleep duration on tab wake so frozen mobile tabs pull latest cloud
 *   updates before any stale local push can fire.
 */
export function useLiveSyncLifecycle({
  configured,
  hydrated,
  state,
  session,
  streamPaused,
  reconnectToken,
  cloudReadyVersion,
  stateRef,
  sessionRef,
  cloudVerifiedRef,
  autoPushBlockedByConflictRef,
  lastAppliedRemoteUpdatedAtRef,
  lastPushedUpdatedAtRef,
  lastSyncedFingerprintRef,
  lastAppliedRemoteAtMsRef,
  lastAppliedCloudIvRef,
  needsRetryPushRef,
  listenerDeadRef,
  pendingPushTimerRef,
  backgroundPauseTimerRef,
  setSession,
  setStatus,
  setSyncActivity,
  setSyncTimestamps,
  setStreamPaused,
  setReconnectToken,
  applyRemoteSnapshot,
  reconcileWithCloud,
  pushStateToRoom,
  flushVerifiedPendingPush,
}: LiveSyncLifecycleParams): void {
  // Keep sibling tabs and floating `/pocket` popup windows in lockstep when another tab pushes/pulls.
  useEffect(() => {
    if (!configured) return;

    const onStorage = (event: StorageEvent) => {
      if (event.key !== SYNC_SESSION_STORAGE_KEY) return;
      const reloaded = loadSyncSession();
      if (!reloaded) {
        if (pendingPushTimerRef.current !== null) {
          window.clearTimeout(pendingPushTimerRef.current);
          pendingPushTimerRef.current = null;
        }
        sessionRef.current = null;
        setSession(null);
        setSyncActivity(null);
        setSyncTimestamps({ lastSentAt: null, lastSyncedAt: null });
        setStatus("local");
        return;
      }

      sessionRef.current = reloaded;
      setSession(reloaded);
      if (reloaded.lastSyncedCloudIv) {
        lastAppliedCloudIvRef.current = reloaded.lastSyncedCloudIv;
      }
      if (reloaded.lastCloudUpdatedAtMs) {
        lastAppliedRemoteAtMsRef.current = reloaded.lastCloudUpdatedAtMs;
      }
      if (reloaded.lastSyncedFingerprint) {
        lastSyncedFingerprintRef.current = reloaded.lastSyncedFingerprint;
      }
      if (reloaded.lastSyncedStateUpdatedAt) {
        lastAppliedRemoteUpdatedAtRef.current = reloaded.lastSyncedStateUpdatedAt;
        lastPushedUpdatedAtRef.current = reloaded.lastSyncedStateUpdatedAt;
      }
      setSyncTimestamps({
        lastSentAt: reloaded.lastPushedAtMs
          ? new Date(reloaded.lastPushedAtMs)
          : null,
        lastSyncedAt: reloaded.lastSyncedAtMs
          ? new Date(reloaded.lastSyncedAtMs)
          : null,
      });

      // Cancel our sibling debounce timer if the active tab already pushed this exact payload.
      if (
        pendingPushTimerRef.current !== null &&
        reloaded.lastSyncedFingerprint &&
        computeSyncedPayloadFingerprint(stateRef.current) ===
          reloaded.lastSyncedFingerprint
      ) {
        window.clearTimeout(pendingPushTimerRef.current);
        pendingPushTimerRef.current = null;
        needsRetryPushRef.current = false;
        autoPushBlockedByConflictRef.current = false;
      }
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [
    autoPushBlockedByConflictRef,
    configured,
    lastAppliedCloudIvRef,
    lastAppliedRemoteAtMsRef,
    lastAppliedRemoteUpdatedAtRef,
    lastPushedUpdatedAtRef,
    lastSyncedFingerprintRef,
    needsRetryPushRef,
    pendingPushTimerRef,
    sessionRef,
    setSession,
    setStatus,
    setSyncActivity,
    setSyncTimestamps,
    stateRef,
  ]);

  // Single live `onSnapshot` subscription while tab is active (paused after 60s in background).
  useEffect(() => {
    if (!configured || !session || streamPaused) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    listenerDeadRef.current = false;

    void subscribeToEncryptedRoom(session, session.deviceId, {
      onRemoteState: (remoteState, remoteUpdatedAtMs, remoteIv) => {
        if (!active) return;
        const currentSession = sessionRef.current ?? session;
        applyRemoteSnapshot(
          currentSession,
          remoteState,
          remoteUpdatedAtMs,
          remoteIv,
          "realtime",
        );
      },
      onDecryptError: () => {
        if (!active) return;
        listenerDeadRef.current = true;
        setStatus("error");
      },
      onConnectionError: () => {
        if (!active) return;
        listenerDeadRef.current = true;
        setStatus(isBrowserOffline() ? "offline" : "error");
      },
    })
      .then((unsub) => {
        if (!active) {
          unsub();
          return;
        }
        unsubscribe = unsub;
        setStatus((prev) => (prev === "connecting" ? "synced" : prev));
      })
      .catch(() => {
        if (!active) return;
        listenerDeadRef.current = true;
        setStatus(isBrowserOffline() ? "offline" : "error");
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [
    applyRemoteSnapshot,
    configured,
    listenerDeadRef,
    reconnectToken,
    session,
    sessionRef,
    setStatus,
    streamPaused,
  ]);

  // Coalesced push to Firestore ONLY after cloud verification succeeds and no divergence block is active.
  useEffect(() => {
    if (!configured || !hydrated || !session) return;
    if (!cloudVerifiedRef.current || autoPushBlockedByConflictRef.current) return;
    if (state.updatedAt === lastAppliedRemoteUpdatedAtRef.current) return;
    if (state.updatedAt === lastPushedUpdatedAtRef.current) return;

    const currentFingerprint = computeSyncedPayloadFingerprint(state);
    if (
      lastSyncedFingerprintRef.current !== null &&
      currentFingerprint === lastSyncedFingerprintRef.current
    ) {
      lastPushedUpdatedAtRef.current = state.updatedAt;
      return;
    }

    const delayMs =
      typeof document !== "undefined" && !document.hasFocus()
        ? PUSH_DEBOUNCE_MS + UNFOCUSED_TAB_EXTRA_DEBOUNCE_MS
        : PUSH_DEBOUNCE_MS;

    const timer = window.setTimeout(() => {
      pendingPushTimerRef.current = null;
      if (!cloudVerifiedRef.current || autoPushBlockedByConflictRef.current) {
        return;
      }
      const activeSession = sessionRef.current ?? session;
      void pushStateToRoom(activeSession, stateRef.current, {
        showSyncingImmediately: false,
      });
    }, delayMs);
    pendingPushTimerRef.current = timer;

    return () => {
      if (pendingPushTimerRef.current === timer) {
        pendingPushTimerRef.current = null;
      }
      window.clearTimeout(timer);
    };
  }, [
    autoPushBlockedByConflictRef,
    cloudReadyVersion,
    cloudVerifiedRef,
    configured,
    hydrated,
    lastAppliedRemoteUpdatedAtRef,
    lastPushedUpdatedAtRef,
    lastSyncedFingerprintRef,
    pendingPushTimerRef,
    pushStateToRoom,
    session,
    sessionRef,
    state,
    stateRef,
  ]);

  // Flush verified pending push on SPA route unmount (e.g. `<Link href="/pocket">` navigation).
  useEffect(() => {
    return () => {
      flushVerifiedPendingPush();
    };
  }, [flushVerifiedPendingPush]);

  // Lifecycle efficiency & wake gate: measure real wall-clock sleep duration so mobile OS timer
  // freezing never skips pulling newer cloud state before local edits can push.
  useEffect(() => {
    if (!configured || !session) return;
    let hiddenAtMs: number | null =
      typeof document !== "undefined" && document.visibilityState === "hidden"
        ? Date.now()
        : null;

    const clearBackgroundPauseTimer = () => {
      if (backgroundPauseTimerRef.current !== null) {
        window.clearTimeout(backgroundPauseTimerRef.current);
        backgroundPauseTimerRef.current = null;
      }
    };

    const handleOnline = () => {
      clearBackgroundPauseTimer();
      setStreamPaused(false);
      listenerDeadRef.current = false;
      setReconnectToken((prev) => prev + 1);
      const activeSession = sessionRef.current ?? session;
      // Always check cloud first on reconnect before flushing any offline retry push.
      cloudVerifiedRef.current = false;
      void reconcileWithCloud(activeSession);
    };

    const handleOffline = () => setStatus("offline");

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtMs = Date.now();
        flushVerifiedPendingPush();
        clearBackgroundPauseTimer();
        backgroundPauseTimerRef.current = window.setTimeout(() => {
          backgroundPauseTimerRef.current = null;
          setStreamPaused(true);
        }, BACKGROUND_PAUSE_DELAY_MS);
        return;
      }

      if (document.visibilityState !== "visible") return;
      const sleptMs = hiddenAtMs !== null ? Date.now() - hiddenAtMs : 0;
      hiddenAtMs = null;
      clearBackgroundPauseTimer();

      if (isBrowserOffline()) {
        setStatus("offline");
        return;
      }

      const activeSession = sessionRef.current ?? session;
      const shouldReconcileOnWake =
        streamPaused ||
        listenerDeadRef.current ||
        !cloudVerifiedRef.current ||
        sleptMs >= WAKE_RECONCILE_THRESHOLD_MS;

      setStreamPaused(false);
      if (listenerDeadRef.current || sleptMs >= WAKE_RECONCILE_THRESHOLD_MS) {
        listenerDeadRef.current = false;
        setReconnectToken((prev) => prev + 1);
      }

      if (shouldReconcileOnWake) {
        if (pendingPushTimerRef.current !== null) {
          window.clearTimeout(pendingPushTimerRef.current);
          pendingPushTimerRef.current = null;
        }
        cloudVerifiedRef.current = false;
        void reconcileWithCloud(activeSession);
      } else if (
        needsRetryPushRef.current &&
        cloudVerifiedRef.current &&
        !autoPushBlockedByConflictRef.current
      ) {
        void pushStateToRoom(activeSession, stateRef.current, {
          showSyncingImmediately: false,
        });
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("pagehide", flushVerifiedPendingPush);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearBackgroundPauseTimer();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("pagehide", flushVerifiedPendingPush);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [
    autoPushBlockedByConflictRef,
    backgroundPauseTimerRef,
    cloudVerifiedRef,
    configured,
    flushVerifiedPendingPush,
    listenerDeadRef,
    needsRetryPushRef,
    pendingPushTimerRef,
    pushStateToRoom,
    reconcileWithCloud,
    session,
    sessionRef,
    setReconnectToken,
    setStatus,
    setStreamPaused,
    stateRef,
    streamPaused,
  ]);
}
