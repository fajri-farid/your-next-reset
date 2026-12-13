"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppStateV1 } from "@/features/accounts/types";
import { generateSyncCredentials } from "@/lib/sync/crypto";
import { isFirebaseSyncConfigured } from "@/lib/sync/firebase-client";
import {
  fetchEncryptedRoom,
  writeEncryptedRoom,
} from "@/lib/sync/firestore-room";
import {
  clearWindowPairingHash,
  parsePairingInput,
  readPairingFromWindowHash,
} from "@/lib/sync/pairing-link";
import {
  areSyncedStatesEqual,
  computeSyncedPayloadFingerprint,
  decidePocketPullAction,
  decideRemoteSnapshotApplication,
  decideTwoWaySyncAction,
  hasCloudChangedSinceLastSync,
  hasUnsyncedPayloadChanges,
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
import {
  isBrowserOffline,
  useLiveSyncLifecycle,
} from "./use-live-sync-lifecycle";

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

export type PocketPullOutcome =
  | "pulled"
  | "up_to_date"
  | "confirm_needed"
  | "not_connected"
  | "offline"
  | "decrypt_failed"
  | "error";

export type PocketPullConfirmResolution =
  | "pulled"
  | "pushed"
  | "cancelled"
  | "offline"
  | "error";

export interface PendingPocketPullConflict {
  remoteState: AppStateV1;
  remoteUpdatedAtMs: number;
  remoteIv: string | null;
}

interface UseLiveSyncOptions {
  state: AppStateV1;
  hydrated: boolean;
  replaceState: (next: AppStateV1) => void;
  onRemoteUpdate?: () => void;
  onPairedFromLink?: () => void;
  onConflictDetected?: () => void;
}

const SYNCING_INDICATOR_DELAY_MS = 280;

/**
 * Coordinates opt-in real-time E2EE Live Sync over Firebase Cloud Firestore.
 *
 * Reliability invariants:
 * - Pull-Before-Push Gate: verifies cloud state on startup, tab wake, and reconnect
 *   before permitting background auto-pushes, preventing stale tabs from overwriting newer cloud data.
 * - Clock-Skew Immunity: tracks per-write AES-GCM `iv` tokens alongside normalized payload
 *   fingerprints (`accounts`, `preferences`, `globalResets`) instead of trusting device clocks.
 * - Cross-Tab Lockstep: syncs `SyncSession` checkpoints across tabs and floating `/pocket` windows.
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
  const [pendingPocketPull, setPendingPocketPull] =
    useState<PendingPocketPullConflict | null>(null);
  const [streamPaused, setStreamPaused] = useState(false);
  const [reconnectToken, setReconnectToken] = useState(0);
  const [cloudReadyVersion, setCloudReadyVersion] = useState(0);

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

  const cloudVerifiedRef = useRef(false);
  const autoPushBlockedByConflictRef = useRef(false);
  const reconcileSeqRef = useRef(0);
  const lastAppliedRemoteUpdatedAtRef = useRef<string | null>(null);
  const lastPushedUpdatedAtRef = useRef<string | null>(null);
  const lastSyncedFingerprintRef = useRef<string | null>(null);
  const lastAppliedRemoteAtMsRef = useRef<number | null>(null);
  const lastAppliedCloudIvRef = useRef<string | null>(null);
  const needsRetryPushRef = useRef(false);
  const listenerDeadRef = useRef(false);
  const pendingPushTimerRef = useRef<number | null>(null);
  const backgroundPauseTimerRef = useRef<number | null>(null);
  const initHandledRef = useRef(false);

  const markCloudVerified = useCallback(() => {
    cloudVerifiedRef.current = true;
    setCloudReadyVersion((prev) => prev + 1);
  }, []);

  const reviveStreamIfNeeded = useCallback(() => {
    if (listenerDeadRef.current || streamPaused) {
      listenerDeadRef.current = false;
      setStreamPaused(false);
      setReconnectToken((prev) => prev + 1);
    }
  }, [streamPaused]);

  const recordCheckpoint = useCallback(
    (
      activeSession: SyncSession,
      params: {
        state: AppStateV1;
        cloudUpdatedAtMs: number;
        cloudIv?: string | null;
        sentAtMs?: number;
        syncedAtMs: number;
      },
    ) => {
      const fingerprint = computeSyncedPayloadFingerprint(params.state);
      const updated = updateSyncSessionCheckpoint(activeSession, {
        lastSyncedStateUpdatedAt: params.state.updatedAt,
        lastSyncedFingerprint: fingerprint,
        ...(params.cloudIv !== undefined
          ? { lastSyncedCloudIv: params.cloudIv }
          : {}),
        lastCloudUpdatedAtMs: params.cloudUpdatedAtMs,
        ...(params.sentAtMs !== undefined
          ? { lastPushedAtMs: params.sentAtMs }
          : {}),
        lastSyncedAtMs: params.syncedAtMs,
      });
      sessionRef.current = updated;
      setSession(updated);
      lastAppliedRemoteAtMsRef.current = params.cloudUpdatedAtMs;
      if (params.cloudIv) {
        lastAppliedCloudIvRef.current = params.cloudIv;
      }
      lastSyncedFingerprintRef.current = fingerprint;
      setSyncTimestamps({
        lastSentAt: updated.lastPushedAtMs
          ? new Date(updated.lastPushedAtMs)
          : null,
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
      remoteIv: string | null,
      source: RemoteSyncSource,
    ): "applied" | "up_to_date" | "kept_local" => {
      const hasUnpushedLocalEdits =
        needsRetryPushRef.current ||
        hasUnsyncedPayloadChanges({
          localState: stateRef.current,
          session: activeSession,
          inMemoryLastSyncedFingerprint: lastSyncedFingerprintRef.current,
        });

      const decision = decideRemoteSnapshotApplication({
        localState: stateRef.current,
        remoteState,
        remoteUpdatedAtMs,
        lastAppliedRemoteAtMs: lastAppliedRemoteAtMsRef.current,
        remoteIv,
        lastAppliedCloudIv:
          lastAppliedCloudIvRef.current ?? activeSession.lastSyncedCloudIv ?? null,
        hasUnpushedLocalEdits,
        source,
      });

      if (!decision.apply) {
        if (decision.reason === "already_equal") {
          const syncedAtMs =
            source === "manual_pull" ? Date.now() : remoteUpdatedAtMs;
          needsRetryPushRef.current = false;
          autoPushBlockedByConflictRef.current = false;
          setPendingPocketPull(null);
          recordCheckpoint(activeSession, {
            state: stateRef.current,
            cloudUpdatedAtMs: remoteUpdatedAtMs,
            cloudIv: remoteIv,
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
      autoPushBlockedByConflictRef.current = false;
      setPendingPocketPull(null);
      replaceState(merged);
      recordCheckpoint(activeSession, {
        state: merged,
        cloudUpdatedAtMs: remoteUpdatedAtMs,
        cloudIv: remoteIv,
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
        const written = await writeEncryptedRoom(
          activeSession,
          targetState,
          activeSession.deviceId,
          lastAppliedRemoteAtMsRef.current ?? activeSession.lastCloudUpdatedAtMs,
        );
        if (indicatorTimer !== null) window.clearTimeout(indicatorTimer);
        lastPushedUpdatedAtRef.current = targetState.updatedAt;
        needsRetryPushRef.current = false;
        autoPushBlockedByConflictRef.current = false;
        setPendingPocketPull(null);
        recordCheckpoint(activeSession, {
          state: targetState,
          cloudUpdatedAtMs: written.updatedAtMs,
          cloudIv: written.iv,
          sentAtMs: written.updatedAtMs,
          syncedAtMs: written.updatedAtMs,
        });
        setSyncActivity({
          kind: "pushed",
          cloudUpdatedAt: new Date(written.updatedAtMs),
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

  /**
   * Verifies cloud room state on cold mount, tab wake, or reconnect BEFORE allowing
   * background auto-pushes. Prevents stale background tabs from overwriting newer cloud data.
   */
  const reconcileWithCloud = useCallback(
    async (activeSession: SyncSession): Promise<void> => {
      if (!configured) return;
      if (isBrowserOffline()) {
        setStatus("offline");
        return;
      }

      const seq = ++reconcileSeqRef.current;
      try {
        const fetched = await fetchEncryptedRoom(activeSession);
        if (
          seq !== reconcileSeqRef.current ||
          sessionRef.current?.roomId !== activeSession.roomId
        ) {
          return;
        }

        if (fetched.decryptFailed) {
          setStatus("error");
          return;
        }

        if (!fetched.exists || !fetched.state) {
          autoPushBlockedByConflictRef.current = false;
          markCloudVerified();
          if (
            needsRetryPushRef.current ||
            stateRef.current.accounts.length > 0
          ) {
            await pushStateToRoom(activeSession, stateRef.current, {
              showSyncingImmediately: false,
            });
          } else {
            setStatus("synced");
          }
          return;
        }

        const cloudMs =
          fetched.updatedAtMs ??
          (Date.parse(fetched.state.updatedAt) || Date.now());
        const cloudMoved = hasCloudChangedSinceLastSync({
          remoteIv: fetched.iv,
          lastSyncedCloudIv:
            lastAppliedCloudIvRef.current ?? activeSession.lastSyncedCloudIv,
          remoteUpdatedAtMs: cloudMs,
          lastAppliedRemoteAtMs: lastAppliedRemoteAtMsRef.current,
        });

        const outcome = applyRemoteSnapshot(
          activeSession,
          fetched.state,
          cloudMs,
          fetched.iv,
          "auto_pull",
        );

        if (outcome === "applied" || outcome === "up_to_date") {
          autoPushBlockedByConflictRef.current = false;
          markCloudVerified();
          return;
        }

        // `kept_local`: safe to auto-push only when the cloud IV has NOT moved since our last sync.
        if (!cloudMoved) {
          autoPushBlockedByConflictRef.current = false;
          markCloudVerified();
          await pushStateToRoom(activeSession, stateRef.current, {
            showSyncingImmediately: false,
          });
          return;
        }

        // Both cloud and local diverged while unsynced: hold auto-push to protect newer cloud data.
        autoPushBlockedByConflictRef.current = true;
        markCloudVerified();
        setStatus("synced");
      } catch {
        if (seq !== reconcileSeqRef.current) return;
        setStatus(isBrowserOffline() ? "offline" : "error");
      }
    },
    [applyRemoteSnapshot, configured, markCloudVerified, pushStateToRoom],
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
          markCloudVerified();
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
          fetched.iv,
          source,
        );

        markCloudVerified();
        reviveStreamIfNeeded();
        return outcome === "applied" ? "pulled" : "up_to_date";
      } catch {
        setStatus(isBrowserOffline() ? "offline" : "error");
        return isBrowserOffline() ? "offline" : "error";
      }
    },
    [applyRemoteSnapshot, configured, markCloudVerified, reviveStreamIfNeeded],
  );

  const activateSession = useCallback(
    (
      credentials: SyncCredentials,
      checkpoint?: {
        lastSyncedStateUpdatedAt?: string | null;
        lastSyncedFingerprint?: string | null;
        lastSyncedCloudIv?: string | null;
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
        lastSyncedAt: saved.lastSyncedAtMs
          ? new Date(saved.lastSyncedAtMs)
          : null,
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
          const differs = !areSyncedStatesEqual(localState, fetched.state);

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
          const mergedFingerprint = computeSyncedPayloadFingerprint(merged);
          lastAppliedRemoteUpdatedAtRef.current = merged.updatedAt;
          lastPushedUpdatedAtRef.current = merged.updatedAt;
          lastAppliedRemoteAtMsRef.current = cloudMs;
          lastAppliedCloudIvRef.current = fetched.iv;
          lastSyncedFingerprintRef.current = mergedFingerprint;
          autoPushBlockedByConflictRef.current = false;
          replaceState(merged);
          activateSession(credentials, {
            lastSyncedStateUpdatedAt: merged.updatedAt,
            lastSyncedFingerprint: mergedFingerprint,
            lastSyncedCloudIv: fetched.iv,
            lastCloudUpdatedAtMs: cloudMs,
            lastPushedAtMs: null,
            lastSyncedAtMs: nowMs,
          });
          markCloudVerified();
          setSyncActivity({ kind: "pulled", cloudUpdatedAt: new Date(cloudMs) });
          setStatus("synced");
          return "joined";
        }

        const saved = activateSession(credentials);
        const written = await writeEncryptedRoom(
          saved,
          localState,
          saved.deviceId,
        );
        lastPushedUpdatedAtRef.current = localState.updatedAt;
        autoPushBlockedByConflictRef.current = false;
        recordCheckpoint(saved, {
          state: localState,
          cloudUpdatedAtMs: written.updatedAtMs,
          cloudIv: written.iv,
          sentAtMs: written.updatedAtMs,
          syncedAtMs: written.updatedAtMs,
        });
        markCloudVerified();
        setSyncActivity({
          kind: "pushed",
          cloudUpdatedAt: new Date(written.updatedAtMs),
        });
        setStatus("synced");
        return "joined";
      } catch {
        setStatus(isBrowserOffline() ? "offline" : "error");
        return "error";
      }
    },
    [
      activateSession,
      configured,
      markCloudVerified,
      recordCheckpoint,
      replaceState,
    ],
  );

  const flushVerifiedPendingPush = useCallback(() => {
    if (pendingPushTimerRef.current === null) return;
    window.clearTimeout(pendingPushTimerRef.current);
    pendingPushTimerRef.current = null;
    const activeSession = sessionRef.current;
    if (
      !configured ||
      !activeSession ||
      !cloudVerifiedRef.current ||
      autoPushBlockedByConflictRef.current
    ) {
      return;
    }
    void pushStateToRoom(activeSession, stateRef.current, {
      showSyncingImmediately: false,
    });
  }, [configured, pushStateToRoom]);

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
      cloudVerifiedRef.current = false;
      autoPushBlockedByConflictRef.current = false;
      lastAppliedRemoteAtMsRef.current = saved.lastCloudUpdatedAtMs ?? null;
      lastAppliedCloudIvRef.current = saved.lastSyncedCloudIv ?? null;
      lastSyncedFingerprintRef.current = saved.lastSyncedFingerprint ?? null;

      const hasUnpushed = hasUnsyncedPayloadChanges({
        localState: stateRef.current,
        session: saved,
      });
      if (!hasUnpushed) {
        lastAppliedRemoteUpdatedAtRef.current = stateRef.current.updatedAt;
        lastPushedUpdatedAtRef.current = stateRef.current.updatedAt;
        if (!lastSyncedFingerprintRef.current) {
          lastSyncedFingerprintRef.current = computeSyncedPayloadFingerprint(
            stateRef.current,
          );
        }
      }

      const frame = requestAnimationFrame(() => {
        sessionRef.current = saved;
        setSession(saved);
        setSyncTimestamps({
          lastSentAt: saved.lastPushedAtMs
            ? new Date(saved.lastPushedAtMs)
            : null,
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
        void reconcileWithCloud(saved);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [configured, hydrated, joinWithCredentials, reconcileWithCloud]);

  useLiveSyncLifecycle({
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
  });

  const enableLiveSync = useCallback(async (): Promise<boolean> => {
    if (!configured) return false;
    setStatus("connecting");
    try {
      const credentials = generateSyncCredentials();
      const saved = activateSession(credentials);
      const written = await writeEncryptedRoom(
        saved,
        stateRef.current,
        saved.deviceId,
      );
      lastPushedUpdatedAtRef.current = stateRef.current.updatedAt;
      autoPushBlockedByConflictRef.current = false;
      recordCheckpoint(saved, {
        state: stateRef.current,
        cloudUpdatedAtMs: written.updatedAtMs,
        cloudIv: written.iv,
        sentAtMs: written.updatedAtMs,
        syncedAtMs: written.updatedAtMs,
      });
      markCloudVerified();
      setSyncActivity({
        kind: "pushed",
        cloudUpdatedAt: new Date(written.updatedAtMs),
      });
      setStatus("synced");
      return true;
    } catch {
      clearSyncSession();
      sessionRef.current = null;
      setSession(null);
      setStatus(isBrowserOffline() ? "offline" : "error");
      return false;
    }
  }, [activateSession, configured, markCloudVerified, recordCheckpoint]);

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
          const fetched = await fetchEncryptedRoom(conflict.credentials);
          const remoteTarget =
            fetched.exists && fetched.state ? fetched.state : conflict.remoteState;
          const cloudMs =
            fetched.updatedAtMs ??
            (Date.parse(remoteTarget.updatedAt) || Date.now());
          const nowMs = Date.now();
          const merged = mergeRemoteStatePreservingSelection(
            stateRef.current,
            remoteTarget,
          );
          const mergedFingerprint = computeSyncedPayloadFingerprint(merged);
          lastAppliedRemoteUpdatedAtRef.current = merged.updatedAt;
          lastPushedUpdatedAtRef.current = merged.updatedAt;
          lastAppliedRemoteAtMsRef.current = cloudMs;
          lastAppliedCloudIvRef.current = fetched.iv;
          lastSyncedFingerprintRef.current = mergedFingerprint;
          autoPushBlockedByConflictRef.current = false;
          replaceState(merged);
          activateSession(conflict.credentials, {
            lastSyncedStateUpdatedAt: merged.updatedAt,
            lastSyncedFingerprint: mergedFingerprint,
            lastSyncedCloudIv: fetched.iv,
            lastCloudUpdatedAtMs: cloudMs,
            lastPushedAtMs: null,
            lastSyncedAtMs: nowMs,
          });
          markCloudVerified();
          setSyncActivity({ kind: "pulled", cloudUpdatedAt: new Date(cloudMs) });
        } else {
          const saved = activateSession(conflict.credentials);
          const refreshedLocal: AppStateV1 = {
            ...stateRef.current,
            updatedAt: new Date().toISOString(),
          };
          replaceState(refreshedLocal);
          const written = await writeEncryptedRoom(
            saved,
            refreshedLocal,
            saved.deviceId,
          );
          lastPushedUpdatedAtRef.current = refreshedLocal.updatedAt;
          autoPushBlockedByConflictRef.current = false;
          recordCheckpoint(saved, {
            state: refreshedLocal,
            cloudUpdatedAtMs: written.updatedAtMs,
            cloudIv: written.iv,
            sentAtMs: written.updatedAtMs,
            syncedAtMs: written.updatedAtMs,
          });
          markCloudVerified();
          setSyncActivity({
            kind: "pushed",
            cloudUpdatedAt: new Date(written.updatedAtMs),
          });
        }
        setStatus("synced");
        return true;
      } catch {
        setStatus(isBrowserOffline() ? "offline" : "error");
        return false;
      }
    },
    [
      activateSession,
      markCloudVerified,
      pendingConflict,
      recordCheckpoint,
      replaceState,
    ],
  );

  const pullNow = useCallback(async (): Promise<ManualPullOutcome> => {
    const activeSession = sessionRef.current;
    if (!activeSession) return "error";
    if (pendingPushTimerRef.current !== null) {
      window.clearTimeout(pendingPushTimerRef.current);
      pendingPushTimerRef.current = null;
    }
    return pullFromRoom(activeSession, "manual_pull");
  }, [pullFromRoom]);

  const pushNow = useCallback(async (): Promise<ManualPushOutcome> => {
    const activeSession = sessionRef.current;
    if (!activeSession) return "error";
    if (pendingPushTimerRef.current !== null) {
      window.clearTimeout(pendingPushTimerRef.current);
      pendingPushTimerRef.current = null;
    }

    autoPushBlockedByConflictRef.current = false;
    markCloudVerified();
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
  }, [markCloudVerified, pushStateToRoom, replaceState]);

  /**
   * Pull-only refresh action for `/pocket` (`Opsi B`):
   * - Never silently pushes stale local state to Firestore.
   * - Immediately pulls when this device has no unsent local edits.
   * - Pauses and surfaces `pendingPocketPull` (`"confirm_needed"`) when unsent local edits
   *   would be overwritten by a differing cloud snapshot.
   */
  const pullForPocket = useCallback(async (): Promise<PocketPullOutcome> => {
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

      if (!fetched.exists || !fetched.state) {
        markCloudVerified();
        setStatus("synced");
        reviveStreamIfNeeded();
        return "up_to_date";
      }

      const localState = stateRef.current;
      const cloudMs =
        fetched.updatedAtMs ??
        (Date.parse(fetched.state.updatedAt) || Date.now());

      const hasUnpushedLocalEdits =
        hadPendingTimer ||
        needsRetryPushRef.current ||
        autoPushBlockedByConflictRef.current ||
        hasUnsyncedPayloadChanges({
          localState,
          session: activeSession,
          inMemoryLastSyncedFingerprint: lastSyncedFingerprintRef.current,
        });

      const pocketAction = decidePocketPullAction({
        localState,
        remoteState: fetched.state,
        hasUnpushedLocalEdits,
      });

      if (pocketAction === "up_to_date") {
        needsRetryPushRef.current = false;
        autoPushBlockedByConflictRef.current = false;
        setPendingPocketPull(null);
        recordCheckpoint(activeSession, {
          state: localState,
          cloudUpdatedAtMs: cloudMs,
          cloudIv: fetched.iv,
          syncedAtMs: Date.now(),
        });
        markCloudVerified();
        setSyncActivity({
          kind: "up_to_date",
          cloudUpdatedAt: new Date(cloudMs),
        });
        setStatus("synced");
        reviveStreamIfNeeded();
        return "up_to_date";
      }

      if (pocketAction === "pull") {
        applyRemoteSnapshot(
          activeSession,
          fetched.state,
          cloudMs,
          fetched.iv,
          "manual_pull",
        );
        markCloudVerified();
        reviveStreamIfNeeded();
        return "pulled";
      }

      autoPushBlockedByConflictRef.current = true;
      markCloudVerified();
      setPendingPocketPull({
        remoteState: fetched.state,
        remoteUpdatedAtMs: cloudMs,
        remoteIv: fetched.iv,
      });
      setStatus("synced");
      reviveStreamIfNeeded();
      return "confirm_needed";
    } catch {
      const offline = isBrowserOffline();
      setStatus(offline ? "offline" : "error");
      return offline ? "offline" : "error";
    }
  }, [
    applyRemoteSnapshot,
    configured,
    markCloudVerified,
    recordCheckpoint,
    reviveStreamIfNeeded,
  ]);

  const confirmPocketPull = useCallback(
    async (
      choice: "pull" | "push" | "cancel",
    ): Promise<PocketPullConfirmResolution> => {
      const pending = pendingPocketPull;
      setPendingPocketPull(null);
      if (!pending || choice === "cancel") return "cancelled";

      const activeSession = sessionRef.current;
      if (!activeSession) return "error";

      if (choice === "pull") {
        applyRemoteSnapshot(
          activeSession,
          pending.remoteState,
          pending.remoteUpdatedAtMs,
          pending.remoteIv,
          "manual_pull",
        );
        autoPushBlockedByConflictRef.current = false;
        markCloudVerified();
        reviveStreamIfNeeded();
        return "pulled";
      }

      const pushOutcome = await pushNow();
      if (pushOutcome === "pushed") return "pushed";
      return pushOutcome === "offline" ? "offline" : "error";
    },
    [
      applyRemoteSnapshot,
      markCloudVerified,
      pendingPocketPull,
      pushNow,
      reviveStreamIfNeeded,
    ],
  );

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
      const hasUnpushedLocalEdits =
        hadPendingTimer ||
        needsRetryPushRef.current ||
        hasUnsyncedPayloadChanges({
          localState,
          session: activeSession,
          inMemoryLastSyncedFingerprint: lastSyncedFingerprintRef.current,
        });

      const remoteState = fetched.exists ? fetched.state : null;
      const cloudMs =
        fetched.updatedAtMs ??
        (remoteState ? Date.parse(remoteState.updatedAt) || Date.now() : null);

      const action = decideTwoWaySyncAction({
        localState,
        remoteState,
        remoteUpdatedAtMs: cloudMs,
        lastAppliedRemoteAtMs: lastAppliedRemoteAtMsRef.current,
        remoteIv: fetched.iv,
        lastSyncedCloudIv:
          lastAppliedCloudIvRef.current ?? activeSession.lastSyncedCloudIv,
        hasUnpushedLocalEdits,
      });

      if (action === "noop") {
        const syncedMs = cloudMs ?? Date.now();
        autoPushBlockedByConflictRef.current = false;
        recordCheckpoint(activeSession, {
          state: localState,
          cloudUpdatedAtMs: syncedMs,
          cloudIv: fetched.iv,
          syncedAtMs: Date.now(),
        });
        markCloudVerified();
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
        applyRemoteSnapshot(
          activeSession,
          remoteState,
          appliedCloudMs,
          fetched.iv,
          "manual_pull",
        );
        markCloudVerified();
        reviveStreamIfNeeded();
        return "pulled";
      }

      autoPushBlockedByConflictRef.current = false;
      markCloudVerified();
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
    applyRemoteSnapshot,
    configured,
    markCloudVerified,
    pushStateToRoom,
    recordCheckpoint,
    replaceState,
    reviveStreamIfNeeded,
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
    setPendingPocketPull(null);
    setSyncActivity(null);
    setSyncTimestamps({ lastSentAt: null, lastSyncedAt: null });
    setStreamPaused(false);
    cloudVerifiedRef.current = false;
    autoPushBlockedByConflictRef.current = false;
    needsRetryPushRef.current = false;
    listenerDeadRef.current = false;
    lastAppliedRemoteAtMsRef.current = null;
    lastAppliedCloudIvRef.current = null;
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
    pendingPocketPull,
    enableLiveSync,
    joinRoomByInput,
    resolveConflict,
    pullNow,
    pushNow,
    pullForPocket,
    confirmPocketPull,
    syncNow,
    disconnect,
  };
}
