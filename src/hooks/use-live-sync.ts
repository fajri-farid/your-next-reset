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
  clearSyncSession,
  loadSyncSession,
  saveSyncSession,
} from "@/lib/sync/session-storage";
import type {
  PendingJoinConflict,
  SyncCredentials,
  SyncSession,
  SyncStatus,
} from "@/lib/sync/types";

export type JoinRoomOutcome =
  | "joined"
  | "conflict"
  | "invalid_code"
  | "decrypt_failed"
  | "unconfigured"
  | "error";

interface UseLiveSyncOptions {
  state: AppStateV1;
  hydrated: boolean;
  replaceState: (next: AppStateV1) => void;
  onRemoteUpdate?: () => void;
  onPairedFromLink?: () => void;
  onConflictDetected?: () => void;
}

const PUSH_DEBOUNCE_MS = 400;
const SYNCING_INDICATOR_DELAY_MS = 280;

/**
 * Coordinates opt-in real-time E2EE Live Sync over Firebase Cloud Firestore.
 * Keeps `localStorage` as the immediate source of truth, ignores echo writes,
 * and falls back cleanly when Firebase environment variables are absent.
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
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [pendingConflict, setPendingConflict] =
    useState<PendingJoinConflict | null>(null);

  const stateRef = useRef<AppStateV1>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const lastAppliedRemoteUpdatedAtRef = useRef<string | null>(null);
  const lastPushedUpdatedAtRef = useRef<string | null>(null);
  const needsRetryPushRef = useRef(false);
  const initHandledRef = useRef(false);

  const activateSession = useCallback((credentials: SyncCredentials): SyncSession => {
    const saved = saveSyncSession(credentials);
    setSession(saved);
    return saved;
  }, []);

  const joinWithCredentials = useCallback(
    async (credentials: SyncCredentials): Promise<JoinRoomOutcome> => {
      if (!configured) return "unconfigured";
      setStatus("connecting");
      try {
        const fetched = await fetchEncryptedRoom(credentials);
        if (fetched.decryptFailed) {
          setStatus(session ? "synced" : "local");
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
            setStatus(session ? "synced" : "local");
            onConflictDetected?.();
            return "conflict";
          }

          lastAppliedRemoteUpdatedAtRef.current = fetched.state.updatedAt;
          lastPushedUpdatedAtRef.current = fetched.state.updatedAt;
          replaceState(fetched.state);
          activateSession(credentials);
          setLastSyncedAt(new Date());
          setStatus("synced");
          return "joined";
        }

        const saved = activateSession(credentials);
        await writeEncryptedRoom(saved, localState, saved.deviceId);
        lastPushedUpdatedAtRef.current = localState.updatedAt;
        setLastSyncedAt(new Date());
        setStatus("synced");
        return "joined";
      } catch {
        setStatus(
          typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error",
        );
        return "error";
      }
    },
    [activateSession, configured, onConflictDetected, replaceState, session],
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
            onPairedFromLink?.();
          }
        });
      });
      return () => cancelAnimationFrame(frame);
    }

    if (!configured) return;
    const saved = loadSyncSession();
    if (saved) {
      const frame = requestAnimationFrame(() => {
        setSession(saved);
        setStatus("connecting");
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [configured, hydrated, joinWithCredentials, onPairedFromLink]);

  // Subscribe to Firestore real-time updates whenever a sync session is active.
  useEffect(() => {
    if (!configured || !session) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void subscribeToEncryptedRoom(session, session.deviceId, {
      onRemoteState: (remoteState) => {
        if (!active) return;
        const currentUpdatedMs = Date.parse(stateRef.current.updatedAt) || 0;
        const remoteUpdatedMs = Date.parse(remoteState.updatedAt) || 0;
        if (remoteUpdatedMs >= currentUpdatedMs) {
          lastAppliedRemoteUpdatedAtRef.current = remoteState.updatedAt;
          lastPushedUpdatedAtRef.current = remoteState.updatedAt;
          replaceState(remoteState);
          onRemoteUpdate?.();
        }
        setLastSyncedAt(new Date());
        setStatus("synced");
      },
      onDecryptError: () => {
        if (!active) return;
        setStatus("error");
      },
      onConnectionError: () => {
        if (!active) return;
        setStatus(
          typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error",
        );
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
        setStatus(
          typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error",
        );
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [configured, onRemoteUpdate, replaceState, session]);

  // Debounced push to Firestore whenever local state changes while paired.
  // Delays flipping to "syncing" by ~280ms so fast writes never flicker the navbar badge.
  useEffect(() => {
    if (!configured || !hydrated || !session) return;
    if (state.updatedAt === lastAppliedRemoteUpdatedAtRef.current) return;
    if (state.updatedAt === lastPushedUpdatedAtRef.current) return;

    let indicatorTimer: number | null = null;
    const timer = window.setTimeout(() => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        needsRetryPushRef.current = true;
        setStatus("offline");
        return;
      }

      indicatorTimer = window.setTimeout(() => {
        setStatus("syncing");
      }, SYNCING_INDICATOR_DELAY_MS);

      void writeEncryptedRoom(session, state, session.deviceId)
        .then(() => {
          if (indicatorTimer !== null) window.clearTimeout(indicatorTimer);
          lastPushedUpdatedAtRef.current = state.updatedAt;
          needsRetryPushRef.current = false;
          setLastSyncedAt(new Date());
          setStatus("synced");
        })
        .catch(() => {
          if (indicatorTimer !== null) window.clearTimeout(indicatorTimer);
          needsRetryPushRef.current = true;
          setStatus(
            typeof navigator !== "undefined" && !navigator.onLine
              ? "offline"
              : "error",
          );
        });
    }, PUSH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      if (indicatorTimer !== null) window.clearTimeout(indicatorTimer);
    };
  }, [configured, hydrated, session, state]);

  // Retry pending pushes automatically when network connectivity returns.
  useEffect(() => {
    if (!configured || !session) return;
    const handleOnline = () => {
      if (!needsRetryPushRef.current) {
        setStatus("synced");
        return;
      }
      setStatus("syncing");
      void writeEncryptedRoom(session, stateRef.current, session.deviceId)
        .then(() => {
          lastPushedUpdatedAtRef.current = stateRef.current.updatedAt;
          needsRetryPushRef.current = false;
          setLastSyncedAt(new Date());
          setStatus("synced");
        })
        .catch(() => {
          setStatus("error");
        });
    };
    const handleOffline = () => setStatus("offline");

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [configured, session]);

  const enableLiveSync = useCallback(async (): Promise<boolean> => {
    if (!configured) return false;
    setStatus("connecting");
    try {
      const credentials = generateSyncCredentials();
      const saved = activateSession(credentials);
      await writeEncryptedRoom(saved, stateRef.current, saved.deviceId);
      lastPushedUpdatedAtRef.current = stateRef.current.updatedAt;
      setLastSyncedAt(new Date());
      setStatus("synced");
      return true;
    } catch {
      clearSyncSession();
      setSession(null);
      setStatus("error");
      return false;
    }
  }, [activateSession, configured]);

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
          lastAppliedRemoteUpdatedAtRef.current = conflict.remoteState.updatedAt;
          lastPushedUpdatedAtRef.current = conflict.remoteState.updatedAt;
          replaceState(conflict.remoteState);
          activateSession(conflict.credentials);
        } else {
          const saved = activateSession(conflict.credentials);
          const refreshedLocal: AppStateV1 = {
            ...stateRef.current,
            updatedAt: new Date().toISOString(),
          };
          replaceState(refreshedLocal);
          await writeEncryptedRoom(saved, refreshedLocal, saved.deviceId);
          lastPushedUpdatedAtRef.current = refreshedLocal.updatedAt;
        }
        setLastSyncedAt(new Date());
        setStatus("synced");
        return true;
      } catch {
        setStatus("error");
        return false;
      }
    },
    [activateSession, pendingConflict, replaceState],
  );

  const disconnect = useCallback(() => {
    clearSyncSession();
    setSession(null);
    setPendingConflict(null);
    setLastSyncedAt(null);
    needsRetryPushRef.current = false;
    setStatus(configured ? "local" : "unconfigured");
  }, [configured]);

  return {
    configured,
    session,
    status,
    lastSyncedAt,
    pendingConflict,
    enableLiveSync,
    joinRoomByInput,
    resolveConflict,
    disconnect,
  };
}
