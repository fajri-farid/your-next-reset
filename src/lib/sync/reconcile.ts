import type { AppStateV1 } from "@/features/accounts/types";

export type RemoteSyncSource = "realtime" | "auto_pull" | "manual_pull";

export type TwoWaySyncAction = "pull" | "push" | "noop";

/**
 * Decides the direction for a single-tap bidirectional Refresh/Sync action
 * (both pulling cloud updates and pushing unpushed local edits):
 * - Missing cloud doc -> `push` local data to initialize the room.
 * - Equal synced payloads -> `noop` (already in sync).
 * - Unpushed local edits when cloud has not moved since last sync -> `push`
 *   (immune to device clock skew).
 * - Clean local device with no unpushed edits -> `pull` cloud updates.
 * - True offline divergence (both sides changed) -> newer `updatedAt` wins.
 */
export function decideTwoWaySyncAction(params: {
  localState: AppStateV1;
  remoteState: AppStateV1 | null;
  remoteUpdatedAtMs: number | null;
  lastAppliedRemoteAtMs: number | null;
  hasUnpushedLocalEdits: boolean;
}): TwoWaySyncAction {
  const {
    localState,
    remoteState,
    remoteUpdatedAtMs,
    lastAppliedRemoteAtMs,
    hasUnpushedLocalEdits,
  } = params;

  if (!remoteState) {
    return "push";
  }

  if (areSyncedStatesEqual(localState, remoteState)) {
    return "noop";
  }

  const cloudChangedSinceLastSync =
    lastAppliedRemoteAtMs === null ||
    remoteUpdatedAtMs === null ||
    remoteUpdatedAtMs > lastAppliedRemoteAtMs;

  if (hasUnpushedLocalEdits && !cloudChangedSinceLastSync) {
    return "push";
  }

  if (!hasUnpushedLocalEdits) {
    return "pull";
  }

  const localUpdatedMs = Date.parse(localState.updatedAt) || 0;
  const remoteUpdatedMs =
    Date.parse(remoteState.updatedAt) || remoteUpdatedAtMs || 0;
  return localUpdatedMs > remoteUpdatedMs ? "push" : "pull";
}

export interface RemoteSyncDecision {
  apply: boolean;
  reason:
    | "manual_force"
    | "realtime_remote_update"
    | "clean_local_pull"
    | "remote_newer_timestamp"
    | "already_equal"
    | "local_offline_edit_newer";
}

/**
 * Builds a deterministic fingerprint of the meaningful synced payload (`accounts` and
 * `preferences`), ignoring device-local `selectedAccountId` and `updatedAt` timestamps.
 * Used to skip redundant Firestore writes when no synced field actually changed.
 */
export function computeSyncedPayloadFingerprint(state: AppStateV1): string {
  return JSON.stringify({
    accounts: state.accounts,
    preferences: state.preferences,
  });
}

/**
 * Compares the meaningful synced payload (`accounts` and `preferences`) of two snapshots,
 * intentionally ignoring device-local `selectedAccountId` and `updatedAt` timestamps.
 */
export function areSyncedStatesEqual(
  local: AppStateV1,
  remote: AppStateV1,
): boolean {
  return (
    computeSyncedPayloadFingerprint(local) ===
    computeSyncedPayloadFingerprint(remote)
  );
}

/**
 * Merges an incoming remote snapshot while preserving this device's currently selected
 * account card when that account still exists in the remote snapshot.
 */
export function mergeRemoteStatePreservingSelection(
  local: AppStateV1,
  remote: AppStateV1,
): AppStateV1 {
  const keepSelected =
    local.selectedAccountId &&
    remote.accounts.some((acc) => acc.id === local.selectedAccountId)
      ? local.selectedAccountId
      : remote.selectedAccountId;

  return {
    ...remote,
    selectedAccountId: keepSelected,
  };
}

/**
 * Decides whether an incoming remote snapshot should overwrite the local browser state.
 *
 * Key invariants:
 * - `manual_pull` always applies whenever remote content differs, bypassing clock skew.
 * - `realtime` updates (already filtered to `updatedByDeviceId !== deviceId`) apply whenever
 *   remote content differs and the cloud `updatedAtMs` has not already been applied, preventing
 *   silent drops when Device B's local clock runs ahead of Device A.
 * - `auto_pull` (on reload, tab wake, or reconnect) applies immediately if this device has no
 *   unpushed offline edits (`!hasUnpushedLocalEdits`), and falls back to timestamp comparison
 *   only when both devices diverged offline.
 */
export function decideRemoteSnapshotApplication(params: {
  localState: AppStateV1;
  remoteState: AppStateV1;
  remoteUpdatedAtMs: number;
  lastAppliedRemoteAtMs: number | null;
  hasUnpushedLocalEdits: boolean;
  source: RemoteSyncSource;
}): RemoteSyncDecision {
  const {
    localState,
    remoteState,
    remoteUpdatedAtMs,
    lastAppliedRemoteAtMs,
    hasUnpushedLocalEdits,
    source,
  } = params;

  if (areSyncedStatesEqual(localState, remoteState)) {
    return { apply: false, reason: "already_equal" };
  }

  if (source === "manual_pull") {
    return { apply: true, reason: "manual_force" };
  }

  if (source === "realtime") {
    if (
      lastAppliedRemoteAtMs !== null &&
      remoteUpdatedAtMs <= lastAppliedRemoteAtMs
    ) {
      return { apply: false, reason: "already_equal" };
    }
    return { apply: true, reason: "realtime_remote_update" };
  }

  // `auto_pull` (initial hydrate, tab wake, or reconnect)
  if (!hasUnpushedLocalEdits) {
    return { apply: true, reason: "clean_local_pull" };
  }

  const localUpdatedMs = Date.parse(localState.updatedAt) || 0;
  const remoteUpdatedMs = Date.parse(remoteState.updatedAt) || 0;
  if (remoteUpdatedMs >= localUpdatedMs) {
    return { apply: true, reason: "remote_newer_timestamp" };
  }

  return { apply: false, reason: "local_offline_edit_newer" };
}
