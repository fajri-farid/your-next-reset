"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppStateV1 } from "@/features/accounts/types";
import { generateSyncCredentials } from "@/lib/sync/crypto";
import { isFirebaseSyncConfigured } from "@/lib/sync/firebase-client";
import {
  fetchEncryptedRoom,
  subscribeToEncryptedRoom,
  writeEncryptedRoom,
} from "@/lib/sync/firestore-room";
import {
  clearWindowPairingHash,
  parsePairingInput,
  readPairingFromWindowHash,
} from "@/lib/sync/pairing-link";
import {
  computeSyncedPayloadFingerprint,
  decideRemoteSnapshotApplication,
  decideTwoWaySyncAction,
  mergeRemoteStatePreservingSelection,
  type RemoteSyncSource,
} from "@/lib/sync/reconcile";
import {
  clearSyncSession,
  loadSyncSession,
  saveSyncSession,
  updateSyncSessionCheckpoint,
} from "@/lib/sync/session-storage";
import type {
  PendingJoinConflict,
  SyncActivity,
  SyncCredentials,
  SyncSession,
  SyncStatus,
  SyncTimestamps,
} from "@/lib/sync/types";

export type JoinRoomOutcome =
  | "joined"
  | "conflict"
  | "invalid_code"
  | "decrypt_failed"
  | "unconfigured"
  | "error";

export type ManualPullOutcome =
  | "pulled"
  | "up_to_date"
  | "empty"
  | "offline"
  | "decrypt_failed"
  | "error";

export type ManualPushOutcome = "pushed" | "offline" | "error";

export type ManualSyncOutcome =
  | "pulled"
  | "pushed"
  | "up_to_date"
  | "not_connected"
  | "offline"
  | "decrypt_failed"
  | "error";

interface UseLiveSyncOptions {
  state: AppStateV1;
  hydrated: boolean;
  replaceState: (next: AppStateV1) => void;
  onRemoteUpdate?: () => void;
  onPairedFromLink?: () => void;
  onConflictDetected?: () => void;
}

/** Coalesces rapid multi-field edits (e.g. 5h + Hit Limit) into one Firestore write. */
const PUSH_DEBOUNCE_MS = 1200;
const SYNCING_INDICATOR_DELAY_MS = 280;
/** Keeps stream warm during quick alt-tabs (< 60s), then pauses idle background streams. */
const BACKGROUND_PAUSE_DELAY_MS = 60_000;

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}

/**
 * Coordinates opt-in real-time E2EE Live Sync over Firebase Cloud Firestore.
 *
 * Efficiency & reliability design for occasional 5h/7d timer updates:
 * - Deduplicates writes via payload fingerprinting + 1.2s coalescing debounce (flushed on tab hide).
 * - Uses a single `onSnapshot` stream while active (no redundant `getDoc` + `onSnapshot` double-read).
 * - Pauses idle streams after 60s in the background and cleanly resumes on return.
 * - Tracks real `lastSentAt` and `lastSyncedAt` timestamps persisted across reloads.
 */
export function useLiveSync({
  state,
  hydrated,
  replaceState,
  onRemoteUpdate,
  onPairedFromLink,
  onConflictDetected,
}: UseLiveSyncOptions) {
  const configured = isFirebaseSyncConfigured();
  const [session, setSession] = useState<SyncSession | null>(null);
  const [status, setStatus] = useState<SyncStatus>(
    configured ? "local" : "unconfigured",
  );
  const [syncActivity, setSyncActivity] = useState<SyncActivity | null>(null);
  const [syncTimestamps, setSyncTimestamps] = useState<SyncTimestamps>({
    lastSentAt: null,
    lastSyncedAt: null,
  });
  const [pendingConflict, setPendingConflict] =
    useState<PendingJoinConflict | null>(null);
  const [streamPaused, setStreamPaused] = useState(false);
  const [reconnectToken, setReconnectToken] = useState(0);

  const stateRef = useRef<AppStateV1>(state);
  const sessionRef = useRef<SyncSession | null>(session);
  const callbacksRef = useRef({
    onRemoteUpdate,
    onPairedFromLink,
    onConflictDetected,
  });

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    callbacksRef.current = {
      onRemoteUpdate,
      onPairedFromLink,
      onConflictDetected,
    };
  }, [onConflictDetected, onPairedFromLink, onRemoteUpdate]);

  const lastAppliedRemoteUpdatedAtRef = useRef<string | null>(null);
  const lastPushedUpdatedAtRef = useRef<string | null>(null);
  const lastSyncedFingerprintRef = useRef<string | null>(null);
  const lastAppliedRemoteAtMsRef = useRef<number | null>(null);
  const needsRetryPushRef = useRef(false);
  const listenerDeadRef = useRef(false);
  const pendingPushTimerRef = useRef<number | null>(null);
  const backgroundPauseTimerRef = useRef<number | null>(null);
  const initHandledRef = useRef(false);

  const recordCheckpoint = useCallback(
    (
      activeSession: SyncSession,
      params: {
        state: AppStateV1;
        cloudUpdatedAtMs: number;
        sentAtMs?: number;
        syncedAtMs: number;
      },
    ) => {
      const updated = updateSyncSessionCheckpoint(activeSession, {
        lastSyncedStateUpdatedAt: params.state.updatedAt,
        lastCloudUpdatedAtMs: params.cloudUpdatedAtMs,
        ...(params.sentAtMs !== undefined
          ? { lastPushedAtMs: params.sentAtMs }
          : {}),
        lastSyncedAtMs: params.syncedAtMs,
      });
      sessionRef.current = updated;
      lastAppliedRemoteAtMsRef.current = params.cloudUpdatedAtMs;
      lastSyncedFingerprintRef.current = computeSyncedPayloadFingerprint(
        params.state,
      );
      setSyncTimestamps({
        lastSentAt: updated.lastPushedAtMs ? new Date(updated.lastPushedAtMs) : null,
        lastSyncedAt: updated.lastSyncedAtMs
          ? new Date(updated.lastSyncedAtMs)
          : null,
      });
    },
    [],
  );

  const applyRemoteSnapshot = useCallback(
    (
      activeSession: SyncSession,
      remoteState: AppStateV1,
      remoteUpdatedAtMs: number,
      source: RemoteSyncSource,
    ): "applied" | "up_to_date" | "kept_local" => {
      const hasUnpushedLocalEdits =
        needsRetryPushRef.current ||
        (Boolean(activeSession.lastSyncedStateUpdatedAt) &&
          stateRef.current.updatedAt !== activeSession.lastSyncedStateUpdatedAt);

      const decision = decideRemoteSnapshotApplication({
        localState: stateRef.current,
        remoteState,
        remoteUpdatedAtMs,
        lastAppliedRemoteAtMs: lastAppliedRemoteAtMsRef.current,
        hasUnpushedLocalEdits,
        source,
      });

      if (!decision.apply) {
        if (decision.reason === "already_equal") {
          const syncedAtMs =
            source === "manual_pull" ? Date.now() : remoteUpdatedAtMs;
          recordCheckpoint(activeSession, {
            state: stateRef.current,
            cloudUpdatedAtMs: remoteUpdatedAtMs,
            syncedAtMs,
          });
          setSyncActivity({
            kind: "up_to_date",
            cloudUpdatedAt: new Date(remoteUpdatedAtMs),
          });
          setStatus("synced");
          return "up_to_date";
        }
        return "kept_local";
      }

      const merged = mergeRemoteStatePreservingSelection(
        stateRef.current,
        remoteState,
      );
      lastAppliedRemoteUpdatedAtRef.current = merged.updatedAt;
      lastPushedUpdatedAtRef.current = merged.updatedAt;
      needsRetryPushRef.current = false;
      replaceState(merged);
      recordCheckpoint(activeSession, {
        state: merged,
        cloudUpdatedAtMs: remoteUpdatedAtMs,
        syncedAtMs: Date.now(),
      });
      setSyncActivity({
        kind: "pulled",
        cloudUpdatedAt: new Date(remoteUpdatedAtMs),
      });
      setStatus("synced");
      if (source !== "manual_pull") {
        callbacksRef.current.onRemoteUpdate?.();
      }
      return "applied";
    },
    [recordCheckpoint, replaceState],
  );

  const pullFromRoom = useCallback(
    async (
      activeSession: SyncSession,
      source: Exclude<RemoteSyncSource, "realtime">,
    ): Promise<ManualPullOutcome> => {
      if (!configured) return "error";
      if (isBrowserOffline()) {
        setStatus("offline");
        return "offline";
      }

      if (source === "manual_pull") {
        setStatus("syncing");
      }

      try {
        const fetched = await fetchEncryptedRoom(activeSession);
        if (fetched.decryptFailed) {
          setStatus("error");
          return "decrypt_failed";
        }

        if (!fetched.exists || !fetched.state) {
          setStatus("synced");
          return "empty";
        }

        const cloudMs =
          fetched.updatedAtMs ??
          (Date.parse(fetched.state.updatedAt) || Date.now());
        const outcome = applyRemoteSnapshot(
          activeSession,
          fetched.state,
          cloudMs,
          source,
        );

        if (listenerDeadRef.current || streamPaused) {
          listenerDeadRef.current = false;
          setStreamPaused(false);
          setReconnectToken((prev) => prev + 1);
        }

        return outcome === "applied" ? "pulled" : "up_to_date";
      } catch {
        setStatus(isBrowserOffline() ? "offline" : "error");
        return isBrowserOffline() ? "offline" : "error";
      }
    },
    [applyRemoteSnapshot, configured, streamPaused],
  );

  const pushStateToRoom = useCallback(
    async (
      activeSession: SyncSession,
      targetState: AppStateV1,
      options: { showSyncingImmediately: boolean; forceWrite?: boolean },
    ): Promise<ManualPushOutcome> => {
      if (isBrowserOffline()) {
        needsRetryPushRef.current = true;
        setStatus("offline");
        return "offline";
      }

      const nextFingerprint = computeSyncedPayloadFingerprint(targetState);
      if (
        !options.forceWrite &&
        lastSyncedFingerprintRef.current !== null &&
        nextFingerprint === lastSyncedFingerprintRef.current
      ) {
        // Nothing in accounts/preferences actually changed; skip redundant Firestore write.
        lastPushedUpdatedAtRef.current = targetState.updatedAt;
        needsRetryPushRef.current = false;
        setStatus("synced");
        return "pushed";
      }

      let indicatorTimer: number | null = null;
      if (options.showSyncingImmediately) {
        setStatus("syncing");
      } else {
        indicatorTimer = window.setTimeout(() => {
          setStatus("syncing");
        }, SYNCING_INDICATOR_DELAY_MS);
      }

      try {
        const writtenAtMs = await writeEncryptedRoom(
          activeSession,
          targetState,
          activeSession.deviceId,
        );
        if (indicatorTimer !== null) window.clearTimeout(indicatorTimer);
        lastPushedUpdatedAtRef.current = targetState.updatedAt;
        needsRetryPushRef.current = false;
        recordCheckpoint(activeSession, {
          state: targetState,
          cloudUpdatedAtMs: writtenAtMs,
          sentAtMs: writtenAtMs,
          syncedAtMs: writtenAtMs,
        });
        setSyncActivity({
          kind: "pushed",
          cloudUpdatedAt: new Date(writtenAtMs),
        });
        setStatus("synced");
        if (listenerDeadRef.current) {
          listenerDeadRef.current = false;
          setReconnectToken((prev) => prev + 1);
        }
        return "pushed";
      } catch {
        if (indicatorTimer !== null) window.clearTimeout(indicatorTimer);
        needsRetryPushRef.current = true;
        setStatus(isBrowserOffline() ? "offline" : "error");
        return isBrowserOffline() ? "offline" : "error";
      }
    },
    [recordCheckpoint],
  );

  const activateSession = useCallback(
    (
      credentials: SyncCredentials,
      checkpoint?: {
        lastSyncedStateUpdatedAt?: string | null;
        lastCloudUpdatedAtMs?: number | null;
        lastPushedAtMs?: number | null;
        lastSyncedAtMs?: number | null;
      },
    ): SyncSession => {
      const saved = saveSyncSession(credentials, checkpoint);
      sessionRef.current = saved;
      setSession(saved);
      setSyncTimestamps({
        lastSentAt: saved.lastPushedAtMs ? new Date(saved.lastPushedAtMs) : null,
        lastSyncedAt: saved.lastSyncedAtMs ? new Date(saved.lastSyncedAtMs) : null,
      });
      return saved;
    },
    [],
  );

  const joinWithCredentials = useCallback(
    async (credentials: SyncCredentials): Promise<JoinRoomOutcome> => {
      if (!configured) return "unconfigured";
      setStatus("connecting");
      try {
        const fetched = await fetchEncryptedRoom(credentials);
        if (fetched.decryptFailed) {
          setStatus(sessionRef.current ? "synced" : "local");
          return "decrypt_failed";
        }

        const localState = stateRef.current;
        if (fetched.exists && fetched.state) {
          const localHasAccounts = localState.accounts.length > 0;
          const remoteHasAccounts = fetched.state.accounts.length > 0;
          const differs =
            JSON.stringify(localState.accounts) !==
            JSON.stringify(fetched.state.accounts);

          if (localHasAccounts && remoteHasAccounts && differs) {
            setPendingConflict({
              credentials,
              remoteState: fetched.state,
              localState,
            });
            setStatus(sessionRef.current ? "synced" : "local");
            callbacksRef.current.onConflictDetected?.();
            return "conflict";
          }

          const cloudMs =
            fetched.updatedAtMs ??
            (Date.parse(fetched.state.updatedAt) || Date.now());
          const nowMs = Date.now();
          const merged = mergeRemoteStatePreservingSelection(
            localState,
            fetched.state,
          );
          lastAppliedRemoteUpdatedAtRef.current = merged.updatedAt;
          lastPushedUpdatedAtRef.current = merged.updatedAt;
          lastAppliedRemoteAtMsRef.current = cloudMs;
          lastSyncedFingerprintRef.current = computeSyncedPayloadFingerprint(merged);
          replaceState(merged);
          activateSession(credentials, {
            lastSyncedStateUpdatedAt: merged.updatedAt,
            lastCloudUpdatedAtMs: cloudMs,
            lastPushedAtMs: null,
            lastSyncedAtMs: nowMs,
          });
          setSyncActivity({ kind: "pulled", cloudUpdatedAt: new Date(cloudMs) });
          setStatus("synced");
          return "joined";
        }

        const saved = activateSession(credentials);
        const writtenAtMs = await writeEncryptedRoom(
          saved,
          localState,
          saved.deviceId,
        );
        lastPushedUpdatedAtRef.current = localState.updatedAt;
        recordCheckpoint(saved, {
          state: localState,
          cloudUpdatedAtMs: writtenAtMs,
          sentAtMs: writtenAtMs,
          syncedAtMs: writtenAtMs,
        });
        setSyncActivity({ kind: "pushed", cloudUpdatedAt: new Date(writtenAtMs) });
        setStatus("synced");
        return "joined";
      } catch {
        setStatus(isBrowserOffline() ? "offline" : "error");
        return "error";
      }
    },
    [activateSession, configured, recordCheckpoint, replaceState],
  );

  // Hydrate existing session or auto-pair from `#sync=` hash once app state is ready.
  useEffect(() => {
    if (!hydrated || initHandledRef.current) return;
    initHandledRef.current = true;

    const hashCreds = readPairingFromWindowHash();
    if (hashCreds) {
      clearWindowPairingHash();
      if (!configured) return;
      const frame = requestAnimationFrame(() => {
        void joinWithCredentials(hashCreds).then((outcome) => {
          if (outcome === "joined") {
            callbacksRef.current.onPairedFromLink?.();
          }
        });
      });
      return () => cancelAnimationFrame(frame);
    }

    if (!configured) return;
    const saved = loadSyncSession();
    if (saved) {
      // Prevent stale localStorage state from pushing to Firestore before the stream delivers cloud state.
      const hasUnpushedLocalEdits = Boolean(
        saved.lastSyncedStateUpdatedAt &&
          stateRef.current.updatedAt !== saved.lastSyncedStateUpdatedAt,
      );
      if (!hasUnpushedLocalEdits) {
        lastAppliedRemoteUpdatedAtRef.current = stateRef.current.updatedAt;
        lastPushedUpdatedAtRef.current = stateRef.current.updatedAt;
        lastSyncedFingerprintRef.current = computeSyncedPayloadFingerprint(
          stateRef.current,
        );
      }
      lastAppliedRemoteAtMsRef.current = saved.lastCloudUpdatedAtMs ?? null;

      const frame = requestAnimationFrame(() => {
        sessionRef.current = saved;
        setSession(saved);
        setSyncTimestamps({
          lastSentAt: saved.lastPushedAtMs ? new Date(saved.lastPushedAtMs) : null,
          lastSyncedAt: saved.lastSyncedAtMs
            ? new Date(saved.lastSyncedAtMs)
            : saved.lastCloudUpdatedAtMs
              ? new Date(saved.lastCloudUpdatedAtMs)
              : null,
        });
        if (saved.lastCloudUpdatedAtMs) {
          setSyncActivity({
            kind: "up_to_date",
            cloudUpdatedAt: new Date(saved.lastCloudUpdatedAtMs),
          });
        }
        setStatus(isBrowserOffline() ? "offline" : "connecting");
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [configured, hydrated, joinWithCredentials]);

  // Single live `onSnapshot` subscription while tab is active (paused after 60s in background).
  useEffect(() => {
    if (!configured || !session || streamPaused) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    listenerDeadRef.current = false;

    void subscribeToEncryptedRoom(session, session.deviceId, {
      onRemoteState: (remoteState, remoteUpdatedAtMs) => {
        if (!active) return;
        const currentSession = sessionRef.current ?? session;
        applyRemoteSnapshot(
          currentSession,
          remoteState,
          remoteUpdatedAtMs,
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
        // Firestore permanently terminates `onSnapshot` on error; mark dead so wake/online/pull revives it.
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
  }, [applyRemoteSnapshot, configured, reconnectToken, session, streamPaused]);

  // Coalesced push to Firestore whenever synced state fields actually change.
  useEffect(() => {
    if (!configured || !hydrated || !session) return;
    if (state.updatedAt === lastAppliedRemoteUpdatedAtRef.current) return;
    if (state.updatedAt === lastPushedUpdatedAtRef.current) return;

    const timer = window.setTimeout(() => {
      pendingPushTimerRef.current = null;
      const activeSession = sessionRef.current ?? session;
      void pushStateToRoom(activeSession, stateRef.current, {
        showSyncingImmediately: false,
      });
    }, PUSH_DEBOUNCE_MS);
    pendingPushTimerRef.current = timer;

    return () => {
      if (pendingPushTimerRef.current === timer) {
        pendingPushTimerRef.current = null;
      }
      window.clearTimeout(timer);
    };
  }, [configured, hydrated, pushStateToRoom, session, state]);

  // Lifecycle efficiency: flush pending pushes on hide, pause idle stream after 60s, resume cleanly on wake/online.
  useEffect(() => {
    if (!configured || !session) return;

    const clearBackgroundPauseTimer = () => {
      if (backgroundPauseTimerRef.current !== null) {
        window.clearTimeout(backgroundPauseTimerRef.current);
        backgroundPauseTimerRef.current = null;
      }
    };

    const flushPendingPush = () => {
      if (pendingPushTimerRef.current === null) return;
      window.clearTimeout(pendingPushTimerRef.current);
      pendingPushTimerRef.current = null;
      const activeSession = sessionRef.current ?? session;
      void pushStateToRoom(activeSession, stateRef.current, {
        showSyncingImmediately: false,
      });
    };

    const handleOnline = () => {
      clearBackgroundPauseTimer();
      setStreamPaused(false);
      if (listenerDeadRef.current) {
        listenerDeadRef.current = false;
        setReconnectToken((prev) => prev + 1);
      }
      const activeSession = sessionRef.current ?? session;
      if (needsRetryPushRef.current) {
        void pushStateToRoom(activeSession, stateRef.current, {
          showSyncingImmediately: true,
        });
      }
    };

    const handleOffline = () => setStatus("offline");

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushPendingPush();
        clearBackgroundPauseTimer();
        backgroundPauseTimerRef.current = window.setTimeout(() => {
          backgroundPauseTimerRef.current = null;
          setStreamPaused(true);
        }, BACKGROUND_PAUSE_DELAY_MS);
        return;
      }

      if (document.visibilityState !== "visible") return;
      clearBackgroundPauseTimer();
      if (isBrowserOffline()) {
        setStatus("offline");
        return;
      }

      const activeSession = sessionRef.current ?? session;
      // Resuming a paused stream automatically re-attaches `onSnapshot` (1 single Firestore read).
      setStreamPaused(false);
      if (listenerDeadRef.current) {
        listenerDeadRef.current = false;
        setReconnectToken((prev) => prev + 1);
      }
      if (needsRetryPushRef.current) {
        void pushStateToRoom(activeSession, stateRef.current, {
          showSyncingImmediately: false,
        });
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("pagehide", flushPendingPush);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearBackgroundPauseTimer();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("pagehide", flushPendingPush);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [configured, pushStateToRoom, session]);

  const enableLiveSync = useCallback(async (): Promise<boolean> => {
    if (!configured) return false;
    setStatus("connecting");
    try {
      const credentials = generateSyncCredentials();
      const saved = activateSession(credentials);
      const writtenAtMs = await writeEncryptedRoom(
        saved,
        stateRef.current,
        saved.deviceId,
      );
      lastPushedUpdatedAtRef.current = stateRef.current.updatedAt;
      recordCheckpoint(saved, {
        state: stateRef.current,
        cloudUpdatedAtMs: writtenAtMs,
        sentAtMs: writtenAtMs,
        syncedAtMs: writtenAtMs,
      });
      setSyncActivity({ kind: "pushed", cloudUpdatedAt: new Date(writtenAtMs) });
      setStatus("synced");
      return true;
    } catch {
      clearSyncSession();
      sessionRef.current = null;
      setSession(null);
      setStatus(isBrowserOffline() ? "offline" : "error");
      return false;
    }
  }, [activateSession, configured, recordCheckpoint]);

  const joinRoomByInput = useCallback(
    async (rawInput: string): Promise<JoinRoomOutcome> => {
      const parsed = parsePairingInput(rawInput);
      if (!parsed) return "invalid_code";
      return joinWithCredentials(parsed);
    },
    [joinWithCredentials],
  );

  const resolveConflict = useCallback(
    async (choice: "use_remote" | "use_local" | "cancel"): Promise<boolean> => {
      const conflict = pendingConflict;
      setPendingConflict(null);
      if (!conflict || choice === "cancel") return false;

      setStatus("connecting");
      try {
        if (choice === "use_remote") {
          const cloudMs = Date.parse(conflict.remoteState.updatedAt) || Date.now();
          const nowMs = Date.now();
          const merged = mergeRemoteStatePreservingSelection(
            stateRef.current,
            conflict.remoteState,
          );
          lastAppliedRemoteUpdatedAtRef.current = merged.updatedAt;
          lastPushedUpdatedAtRef.current = merged.updatedAt;
          lastAppliedRemoteAtMsRef.current = cloudMs;
          lastSyncedFingerprintRef.current = computeSyncedPayloadFingerprint(merged);
          replaceState(merged);
          activateSession(conflict.credentials, {
            lastSyncedStateUpdatedAt: merged.updatedAt,
            lastCloudUpdatedAtMs: cloudMs,
            lastPushedAtMs: null,
            lastSyncedAtMs: nowMs,
          });
          setSyncActivity({ kind: "pulled", cloudUpdatedAt: new Date(cloudMs) });
        } else {
          const saved = activateSession(conflict.credentials);
          const refreshedLocal: AppStateV1 = {
            ...stateRef.current,
            updatedAt: new Date().toISOString(),
          };
          replaceState(refreshedLocal);
          const writtenAtMs = await writeEncryptedRoom(
            saved,
            refreshedLocal,
            saved.deviceId,
          );
          lastPushedUpdatedAtRef.current = refreshedLocal.updatedAt;
          recordCheckpoint(saved, {
            state: refreshedLocal,
            cloudUpdatedAtMs: writtenAtMs,
            sentAtMs: writtenAtMs,
            syncedAtMs: writtenAtMs,
          });
          setSyncActivity({ kind: "pushed", cloudUpdatedAt: new Date(writtenAtMs) });
        }
        setStatus("synced");
        return true;
      } catch {
        setStatus(isBrowserOffline() ? "offline" : "error");
        return false;
      }
    },
    [activateSession, pendingConflict, recordCheckpoint, replaceState],
  );

  const pullNow = useCallback(async (): Promise<ManualPullOutcome> => {
    const activeSession = sessionRef.current;
    if (!activeSession) return "error";
    return pullFromRoom(activeSession, "manual_pull");
  }, [pullFromRoom]);

  const pushNow = useCallback(async (): Promise<ManualPushOutcome> => {
    const activeSession = sessionRef.current;
    if (!activeSession) return "error";
    if (pendingPushTimerRef.current !== null) {
      window.clearTimeout(pendingPushTimerRef.current);
      pendingPushTimerRef.current = null;
    }

    const refreshedLocal: AppStateV1 = {
      ...stateRef.current,
      updatedAt: new Date().toISOString(),
    };
    lastPushedUpdatedAtRef.current = refreshedLocal.updatedAt;
    replaceState(refreshedLocal);
    return pushStateToRoom(activeSession, refreshedLocal, {
      showSyncingImmediately: true,
      forceWrite: true,
    });
  }, [pushStateToRoom, replaceState]);

  const syncNow = useCallback(async (): Promise<ManualSyncOutcome> => {
    const activeSession = sessionRef.current;
    if (!configured || !activeSession) return "not_connected";
    if (isBrowserOffline()) {
      setStatus("offline");
      return "offline";
    }

    const hadPendingTimer = pendingPushTimerRef.current !== null;
    if (pendingPushTimerRef.current !== null) {
      window.clearTimeout(pendingPushTimerRef.current);
      pendingPushTimerRef.current = null;
    }

    setStatus("syncing");

    try {
      const fetched = await fetchEncryptedRoom(activeSession);
      if (fetched.decryptFailed) {
        setStatus("error");
        return "decrypt_failed";
      }

      const localState = stateRef.current;
      const currentFingerprint = computeSyncedPayloadFingerprint(localState);
      const hasUnpushedLocalEdits =
        hadPendingTimer ||
        needsRetryPushRef.current ||
        (lastSyncedFingerprintRef.current !== null &&
          currentFingerprint !== lastSyncedFingerprintRef.current) ||
        (Boolean(activeSession.lastSyncedStateUpdatedAt) &&
          localState.updatedAt !== activeSession.lastSyncedStateUpdatedAt);

      const remoteState = fetched.exists ? fetched.state : null;
      const cloudMs =
        fetched.updatedAtMs ??
        (remoteState ? Date.parse(remoteState.updatedAt) || Date.now() : null);

      const action = decideTwoWaySyncAction({
        localState,
        remoteState,
        remoteUpdatedAtMs: cloudMs,
        lastAppliedRemoteAtMs: lastAppliedRemoteAtMsRef.current,
        hasUnpushedLocalEdits,
      });

      const reviveStreamIfNeeded = () => {
        if (listenerDeadRef.current || streamPaused) {
          listenerDeadRef.current = false;
          setStreamPaused(false);
          setReconnectToken((prev) => prev + 1);
        }
      };

      if (action === "noop") {
        const syncedMs = cloudMs ?? Date.now();
        recordCheckpoint(activeSession, {
          state: localState,
          cloudUpdatedAtMs: syncedMs,
          syncedAtMs: Date.now(),
        });
        setSyncActivity({
          kind: "up_to_date",
          cloudUpdatedAt: new Date(syncedMs),
        });
        setStatus("synced");
        reviveStreamIfNeeded();
        return "up_to_date";
      }

      if (action === "pull" && remoteState) {
        const appliedCloudMs = cloudMs ?? Date.now();
        const merged = mergeRemoteStatePreservingSelection(
          localState,
          remoteState,
        );
        lastAppliedRemoteUpdatedAtRef.current = merged.updatedAt;
        lastPushedUpdatedAtRef.current = merged.updatedAt;
        needsRetryPushRef.current = false;
        replaceState(merged);
        recordCheckpoint(activeSession, {
          state: merged,
          cloudUpdatedAtMs: appliedCloudMs,
          syncedAtMs: Date.now(),
        });
        setSyncActivity({
          kind: "pulled",
          cloudUpdatedAt: new Date(appliedCloudMs),
        });
        setStatus("synced");
        reviveStreamIfNeeded();
        return "pulled";
      }

      const refreshedLocal: AppStateV1 = {
        ...localState,
        updatedAt: new Date().toISOString(),
      };
      lastPushedUpdatedAtRef.current = refreshedLocal.updatedAt;
      replaceState(refreshedLocal);
      const pushOutcome = await pushStateToRoom(activeSession, refreshedLocal, {
        showSyncingImmediately: true,
        forceWrite: true,
      });
      reviveStreamIfNeeded();
      return pushOutcome;
    } catch {
      const offline = isBrowserOffline();
      setStatus(offline ? "offline" : "error");
      return offline ? "offline" : "error";
    }
  }, [
    configured,
    pushStateToRoom,
    recordCheckpoint,
    replaceState,
    streamPaused,
  ]);

  const disconnect = useCallback(() => {
    if (pendingPushTimerRef.current !== null) {
      window.clearTimeout(pendingPushTimerRef.current);
      pendingPushTimerRef.current = null;
    }
    if (backgroundPauseTimerRef.current !== null) {
      window.clearTimeout(backgroundPauseTimerRef.current);
      backgroundPauseTimerRef.current = null;
    }
    clearSyncSession();
    sessionRef.current = null;
    setSession(null);
    setPendingConflict(null);
    setSyncActivity(null);
    setSyncTimestamps({ lastSentAt: null, lastSyncedAt: null });
    setStreamPaused(false);
    needsRetryPushRef.current = false;
    listenerDeadRef.current = false;
    lastAppliedRemoteAtMsRef.current = null;
    lastSyncedFingerprintRef.current = null;
    setStatus(configured ? "local" : "unconfigured");
  }, [configured]);

  return {
    configured,
    session,
    status,
    syncActivity,
    syncTimestamps,
    pendingConflict,
    enableLiveSync,
    joinRoomByInput,
    resolveConflict,
    pullNow,
    pushNow,
    syncNow,
    disconnect,
  };
}
