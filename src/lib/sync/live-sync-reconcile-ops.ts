import type { AppStateV1 } from "@/features/accounts/types";
import {
  hasPendingLocalEdits,
  resolveCloudTimestampMs,
  SYNCING_INDICATOR_DELAY_MS,
} from "./live-sync-helpers";
import type {
  LiveSyncCommandContext,
  LiveSyncTrackingState,
  ManualPushOutcome,
} from "./live-sync-types";
import {
  computeSyncedPayloadFingerprint,
  decideRemoteSnapshotApplication,
  hasCloudChangedSinceLastSync,
  mergeRemoteStatePreservingSelection,
  type RemoteSyncSource,
} from "./reconcile";
import type { SyncSession } from "./types";

export interface ReconcileOpsHost extends LiveSyncCommandContext {
  readonly tracking: LiveSyncTrackingState;
  notifyRemoteUpdate(): void;
  reviveDeadStream(): void;
}

/**
 * Applies a remote encrypted room snapshot locally when reconciliation rules determine
 * the cloud state should win over (or confirm equality with) the current browser state.
 */
export function applyRemoteRoomSnapshot(
  host: ReconcileOpsHost,
  activeSession: SyncSession,
  remoteState: AppStateV1,
  remoteUpdatedAtMs: number,
  remoteIv: string | null,
  source: RemoteSyncSource,
): "applied" | "up_to_date" | "kept_local" {
  const localState = host.getLocalState();
  const hasUnpushed = hasPendingLocalEdits({
    localState,
    session: activeSession,
    inMemoryLastSyncedFingerprint: host.tracking.lastSyncedFingerprint,
    needsRetryPush: host.tracking.needsRetryPush,
    autoPushBlockedByConflict: host.tracking.autoPushBlockedByConflict,
  });

  // Protect unpushed local edits while initial/wake cloud verification is still running.
  const effectiveSource: RemoteSyncSource =
    source === "realtime" && !host.tracking.cloudVerified ? "auto_pull" : source;

  const decision = decideRemoteSnapshotApplication({
    localState,
    remoteState,
    remoteUpdatedAtMs,
    lastAppliedRemoteAtMs: host.tracking.lastAppliedRemoteAtMs,
    remoteIv,
    lastAppliedCloudIv:
      host.tracking.lastAppliedCloudIv ?? activeSession.lastSyncedCloudIv ?? null,
    hasUnpushedLocalEdits: hasUnpushed,
    source: effectiveSource,
  });

  if (!decision.apply) {
    if (decision.reason === "already_equal") {
      const syncedAtMs =
        source === "manual_pull" ? host.deps.now() : remoteUpdatedAtMs;
      host.tracking.needsRetryPush = false;
      host.tracking.autoPushBlockedByConflict = false;
      host.patchSnapshot({ pendingPocketPull: null });
      host.recordCheckpoint(activeSession, {
        state: localState,
        cloudUpdatedAtMs: remoteUpdatedAtMs,
        cloudIv: remoteIv,
        syncedAtMs,
      });
      host.patchSnapshot({
        syncActivity: {
          kind: "up_to_date",
          cloudUpdatedAt: new Date(remoteUpdatedAtMs),
        },
        status: "synced",
      });
      return "up_to_date";
    }
    return "kept_local";
  }

  const merged = mergeRemoteStatePreservingSelection(localState, remoteState);
  host.tracking.lastAppliedRemoteUpdatedAt = merged.updatedAt;
  host.tracking.lastPushedUpdatedAt = merged.updatedAt;
  host.tracking.needsRetryPush = false;
  host.tracking.autoPushBlockedByConflict = false;
  host.patchSnapshot({ pendingPocketPull: null });
  host.replaceLocalState(merged);
  host.recordCheckpoint(activeSession, {
    state: merged,
    cloudUpdatedAtMs: remoteUpdatedAtMs,
    cloudIv: remoteIv,
    syncedAtMs: host.deps.now(),
  });
  host.patchSnapshot({
    syncActivity: { kind: "pulled", cloudUpdatedAt: new Date(remoteUpdatedAtMs) },
    status: "synced",
  });
  if (source !== "manual_pull") host.notifyRemoteUpdate();
  return "applied";
}

/**
 * Encrypts and pushes `targetState` to Firestore, updating checkpoints and guarding
 * against sessions disconnected while the network write was in-flight.
 */
export async function pushLocalStateToRoom(
  host: ReconcileOpsHost,
  activeSession: SyncSession,
  targetState: AppStateV1,
  options: { showSyncingImmediately: boolean; forceWrite?: boolean },
): Promise<ManualPushOutcome> {
  if (host.deps.isOffline()) {
    host.tracking.needsRetryPush = true;
    host.patchSnapshot({ status: "offline" });
    return "offline";
  }

  const nextFingerprint = computeSyncedPayloadFingerprint(targetState);
  if (
    !options.forceWrite &&
    host.tracking.lastSyncedFingerprint !== null &&
    nextFingerprint === host.tracking.lastSyncedFingerprint
  ) {
    host.tracking.lastPushedUpdatedAt = targetState.updatedAt;
    host.tracking.needsRetryPush = false;
    host.patchSnapshot({ status: "synced" });
    return "pushed";
  }

  let indicatorTimer: ReturnType<typeof setTimeout> | null = null;
  if (options.showSyncingImmediately) {
    host.patchSnapshot({ status: "syncing" });
  } else {
    indicatorTimer = host.deps.setTimer(() => {
      if (host.isSessionCurrent(activeSession)) {
        host.patchSnapshot({ status: "syncing" });
      }
    }, SYNCING_INDICATOR_DELAY_MS);
  }

  try {
    const written = await host.deps.writeRoom(
      activeSession,
      targetState,
      activeSession.deviceId,
      host.tracking.lastAppliedRemoteAtMs ?? activeSession.lastCloudUpdatedAtMs,
    );
    if (indicatorTimer !== null) host.deps.clearTimer(indicatorTimer);
    if (!host.isSessionCurrent(activeSession)) return "error";

    host.tracking.lastPushedUpdatedAt = targetState.updatedAt;
    host.tracking.needsRetryPush = false;
    host.tracking.autoPushBlockedByConflict = false;
    host.patchSnapshot({ pendingPocketPull: null });
    host.recordCheckpoint(activeSession, {
      state: targetState,
      cloudUpdatedAtMs: written.updatedAtMs,
      cloudIv: written.iv,
      sentAtMs: written.updatedAtMs,
      syncedAtMs: written.updatedAtMs,
    });
    host.patchSnapshot({
      syncActivity: {
        kind: "pushed",
        cloudUpdatedAt: new Date(written.updatedAtMs),
      },
      status: "synced",
    });
    host.reviveDeadStream();
    return "pushed";
  } catch {
    if (indicatorTimer !== null) host.deps.clearTimer(indicatorTimer);
    const offline = host.deps.isOffline();
    if (host.isSessionCurrent(activeSession)) {
      host.tracking.needsRetryPush = true;
      host.patchSnapshot({ status: offline ? "offline" : "error" });
    }
    return offline ? "offline" : "error";
  }
}

/**
 * Pull-Before-Push Gate: verifies cloud state on startup, tab wake, or reconnect
 * before allowing background auto-pushes so stale tabs never overwrite newer cloud data.
 */
export async function reconcileCloudRoom(
  host: ReconcileOpsHost,
  activeSession: SyncSession,
): Promise<void> {
  if (!host.getSnapshot().configured) return;
  if (host.deps.isOffline()) {
    host.patchSnapshot({ status: "offline" });
    return;
  }

  const seq = ++host.tracking.reconcileSeq;
  try {
    const fetched = await host.deps.fetchRoom(activeSession);
    if (seq !== host.tracking.reconcileSeq || !host.isSessionCurrent(activeSession)) {
      return;
    }
    if (fetched.decryptFailed) {
      host.patchSnapshot({ status: "error" });
      return;
    }

    if (!fetched.exists || !fetched.state) {
      host.tracking.autoPushBlockedByConflict = false;
      host.markCloudVerified();
      const localState = host.getLocalState();
      if (host.tracking.needsRetryPush || localState.accounts.length > 0) {
        await pushLocalStateToRoom(host, activeSession, localState, {
          showSyncingImmediately: false,
        });
      } else {
        host.patchSnapshot({ status: "synced" });
      }
      return;
    }

    const cloudMs = resolveCloudTimestampMs(
      fetched.updatedAtMs,
      fetched.state,
      host.deps.now(),
    );
    const cloudMoved = hasCloudChangedSinceLastSync({
      remoteIv: fetched.iv,
      lastSyncedCloudIv:
        host.tracking.lastAppliedCloudIv ?? activeSession.lastSyncedCloudIv,
      remoteUpdatedAtMs: cloudMs,
      lastAppliedRemoteAtMs: host.tracking.lastAppliedRemoteAtMs,
    });

    const outcome = applyRemoteRoomSnapshot(
      host,
      activeSession,
      fetched.state,
      cloudMs,
      fetched.iv,
      "auto_pull",
    );
    if (outcome === "applied" || outcome === "up_to_date") {
      host.tracking.autoPushBlockedByConflict = false;
      host.markCloudVerified();
      return;
    }

    if (!cloudMoved) {
      host.tracking.autoPushBlockedByConflict = false;
      host.markCloudVerified();
      await pushLocalStateToRoom(host, activeSession, host.getLocalState(), {
        showSyncingImmediately: false,
      });
      return;
    }

    host.tracking.autoPushBlockedByConflict = true;
    host.markCloudVerified();
    host.patchSnapshot({ status: "synced" });
  } catch {
    if (seq !== host.tracking.reconcileSeq || !host.isSessionCurrent(activeSession)) {
      return;
    }
    host.patchSnapshot({ status: host.deps.isOffline() ? "offline" : "error" });
  }
}
