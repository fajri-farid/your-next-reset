"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { AppStateV1 } from "@/features/accounts/types";
import { LiveSyncCoordinator } from "@/lib/sync/live-sync-coordinator";

export type {
  JoinRoomOutcome,
  ManualPullOutcome,
  ManualPushOutcome,
  ManualSyncOutcome,
  PendingPocketPullConflict,
  PocketPullConfirmResolution,
  PocketPullOutcome,
} from "@/lib/sync/live-sync-types";

interface UseLiveSyncOptions {
  state: AppStateV1;
  hydrated: boolean;
  replaceState: (next: AppStateV1) => void;
  onRemoteUpdate?: () => void;
  onPairedFromLink?: () => void;
  onConflictDetected?: () => void;
}

/**
 * Thin React adapter over `LiveSyncCoordinator`.
 *
 * All sync invariants (pull-before-push gate, IV/fingerprint reconciliation, cross-tab
 * lockstep, and background stream pause) live inside the non-React coordinator class so
 * they remain modular, deterministic, and directly testable without React.
 */
export function useLiveSync({
  state,
  hydrated,
  replaceState,
  onRemoteUpdate,
  onPairedFromLink,
  onConflictDetected,
}: UseLiveSyncOptions) {
  const [coordinator] = useState(
    () =>
      new LiveSyncCoordinator(state, {
        replaceState,
        onRemoteUpdate,
        onPairedFromLink,
        onConflictDetected,
      }),
  );

  const snapshot = useSyncExternalStore(
    coordinator.subscribe,
    coordinator.getSnapshot,
    coordinator.getSnapshot,
  );

  useEffect(() => {
    coordinator.setCallbacks({
      replaceState,
      onRemoteUpdate,
      onPairedFromLink,
      onConflictDetected,
    });
  }, [
    coordinator,
    onConflictDetected,
    onPairedFromLink,
    onRemoteUpdate,
    replaceState,
  ]);

  useEffect(() => {
    coordinator.syncLocalState(state, hydrated);
  }, [coordinator, hydrated, state]);

  useEffect(() => coordinator.mountBrowserLifecycle(), [coordinator]);

  return {
    configured: snapshot.configured,
    session: snapshot.session,
    status: snapshot.status,
    syncActivity: snapshot.syncActivity,
    syncTimestamps: snapshot.syncTimestamps,
    pendingConflict: snapshot.pendingConflict,
    pendingPocketPull: snapshot.pendingPocketPull,
    enableLiveSync: coordinator.enableLiveSync,
    joinRoomByInput: coordinator.joinRoomByInput,
    resolveConflict: coordinator.resolveConflict,
    pullNow: coordinator.pullNow,
    pushNow: coordinator.pushNow,
    pullForPocket: coordinator.pullForPocket,
    confirmPocketPull: coordinator.confirmPocketPull,
    syncNow: coordinator.syncNow,
    disconnect: coordinator.disconnect,
  };
}
