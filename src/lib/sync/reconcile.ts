import type { AppStateV1 } from "@/features/accounts/types";
import type { SyncSession } from "./types";

export type RemoteSyncSource = "realtime" | "auto_pull" | "manual_pull";

export type TwoWaySyncAction = "pull" | "push" | "noop";

export type PocketPullAction = "pull" | "up_to_date" | "confirm_needed";

/**
 * Decides the safe pull-only outcome for the `/pocket` Refresh (`↻`) button:
 * - Never auto-pushes local state to Firestore.
 * - Missing cloud snapshot or identical synced payloads -> `up_to_date`.
 * - Clean local state (`!hasUnpushedLocalEdits`) -> `pull` latest cloud state.
 * - Unsent local edits that differ from the cloud snapshot -> `confirm_needed`
 *   so the user chooses explicitly instead of losing local or cloud updates.
 */
export function decidePocketPullAction(params: {
  localState: AppStateV1;
  remoteState: AppStateV1 | null;
  hasUnpushedLocalEdits: boolean;
}): PocketPullAction {
  const { localState, remoteState, hasUnpushedLocalEdits } = params;
  if (!remoteState || areSyncedStatesEqual(localState, remoteState)) {
    return "up_to_date";
  }
  return hasUnpushedLocalEdits ? "confirm_needed" : "pull";
}

/**
 * Checks whether the encrypted cloud document has changed since this browser's last
 * confirmed sync checkpoint.
 *
 * Prefers comparing the per-write random 96-bit AES-GCM `iv` whenever both sides have
 * one recorded, making cloud-change detection 100% immune to clock skew across devices
 * (e.g. a phone lagging or leading a laptop by several seconds). Falls back to
 * `updatedAtMs` comparison only for legacy sessions that predate `lastSyncedCloudIv`.
 */
export function hasCloudChangedSinceLastSync(params: {
  remoteIv?: string | null;
  lastSyncedCloudIv?: string | null;
  remoteUpdatedAtMs: number | null;
  lastAppliedRemoteAtMs: number | null;
}): boolean {
  const {
    remoteIv,
    lastSyncedCloudIv,
    remoteUpdatedAtMs,
    lastAppliedRemoteAtMs,
  } = params;

  if (remoteIv && lastSyncedCloudIv) {
    return remoteIv !== lastSyncedCloudIv;
  }

  return (
    lastAppliedRemoteAtMs === null ||
    remoteUpdatedAtMs === null ||
    remoteUpdatedAtMs > lastAppliedRemoteAtMs
  );
}

/**
 * Determines whether the local state contains meaningful edits that have not yet been
 * confirmed synced with the cloud room.
 *
 * Compares the normalized synced payload fingerprint first so timestamp-only bumps or
 * cross-tab selection updates never falsely flag an unsynced edit. Falls back to
 * `lastSyncedStateUpdatedAt` only when upgrading a legacy session without a saved fingerprint.
 */
export function hasUnsyncedPayloadChanges(params: {
  localState: AppStateV1;
  session: Pick<
    SyncSession,
    "lastSyncedFingerprint" | "lastSyncedStateUpdatedAt"
  > | null;
  inMemoryLastSyncedFingerprint?: string | null;
}): boolean {
  const { localState, session, inMemoryLastSyncedFingerprint } = params;
  if (!session) return false;

  const baselineFingerprint =
    inMemoryLastSyncedFingerprint ?? session.lastSyncedFingerprint ?? null;
  if (baselineFingerprint !== null) {
    return computeSyncedPayloadFingerprint(localState) !== baselineFingerprint;
  }

  return Boolean(
    session.lastSyncedStateUpdatedAt &&
      localState.updatedAt !== session.lastSyncedStateUpdatedAt,
  );
}

/**
 * Decides the direction for a bidirectional Refresh/Sync action:
 * - Missing cloud doc -> `push` local data to initialize the room.
 * - Equal synced payloads -> `noop` (already in sync).
 * - Unpushed local edits when cloud has not moved since last sync (`iv` unchanged) -> `push`.
 * - Clean local device with no unpushed edits -> `pull` cloud updates.
 * - True offline divergence (both sides changed) -> newer `updatedAt` wins.
 */
export function decideTwoWaySyncAction(params: {
  localState: AppStateV1;
  remoteState: AppStateV1 | null;
  remoteUpdatedAtMs: number | null;
  lastAppliedRemoteAtMs: number | null;
  remoteIv?: string | null;
  lastSyncedCloudIv?: string | null;
  hasUnpushedLocalEdits: boolean;
}): TwoWaySyncAction {
  const {
    localState,
    remoteState,
    remoteUpdatedAtMs,
    lastAppliedRemoteAtMs,
    remoteIv,
    lastSyncedCloudIv,
    hasUnpushedLocalEdits,
  } = params;

  if (!remoteState) {
    return "push";
  }

  if (areSyncedStatesEqual(localState, remoteState)) {
    return "noop";
  }

  const cloudChangedSinceLastSync = hasCloudChangedSinceLastSync({
    remoteIv,
    lastSyncedCloudIv,
    remoteUpdatedAtMs,
    lastAppliedRemoteAtMs,
  });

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
 * Builds a deterministic fingerprint of the meaningful synced payload (`accounts`,
 * `preferences`, and `globalResets`), ignoring device-local `selectedAccountId` and
 * `updatedAt` timestamps.
 *
 * Normalizes optional defaults and empty arrays (`bonusResets: []` vs `undefined`,
 * `globalResets: []` vs `undefined`) so post-decryption sanitizer output matches
 * in-memory state transitions 1-for-1.
 */
export function computeSyncedPayloadFingerprint(state: AppStateV1): string {
  return JSON.stringify({
    accounts: state.accounts.map((acc) => ({
      ...acc,
      workMode: acc.workMode ?? "relay",
      poolName: acc.poolName ?? null,
      bonusResets:
        acc.bonusResets && acc.bonusResets.length > 0
          ? acc.bonusResets
          : undefined,
    })),
    preferences: state.preferences,
    globalResets:
      state.globalResets && state.globalResets.length > 0
        ? state.globalResets
        : undefined,
    sayHiPlans:
      state.sayHiPlans && state.sayHiPlans.length > 0
        ? state.sayHiPlans
        : undefined,
  });
}

/**
 * Compares the meaningful synced payload (`accounts`, `preferences`, and `globalResets`)
 * of two snapshots, intentionally ignoring device-local `selectedAccountId` and `updatedAt`.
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
 * - `realtime` updates apply whenever remote content differs and the cloud `iv` (or
 *   fallback `updatedAtMs`) has not already been applied, preventing silent drops even
 *   when one device's system clock lags or leads another device.
 * - `auto_pull` (on cold load, tab wake, or reconnect) applies immediately if this device
 *   has no unpushed offline edits (`!hasUnpushedLocalEdits`), keeps unpushed local edits
 *   when the cloud `iv` has not moved since our last sync, and falls back to timestamp
 *   comparison only when both devices diverged offline.
 */
export function decideRemoteSnapshotApplication(params: {
  localState: AppStateV1;
  remoteState: AppStateV1;
  remoteUpdatedAtMs: number;
  lastAppliedRemoteAtMs: number | null;
  remoteIv?: string | null;
  lastAppliedCloudIv?: string | null;
  hasUnpushedLocalEdits: boolean;
  source: RemoteSyncSource;
}): RemoteSyncDecision {
  const {
    localState,
    remoteState,
    remoteUpdatedAtMs,
    lastAppliedRemoteAtMs,
    remoteIv,
    lastAppliedCloudIv,
    hasUnpushedLocalEdits,
    source,
  } = params;

  if (areSyncedStatesEqual(localState, remoteState)) {
    return { apply: false, reason: "already_equal" };
  }

  if (source === "manual_pull") {
    return { apply: true, reason: "manual_force" };
  }

  const cloudMoved = hasCloudChangedSinceLastSync({
    remoteIv,
    lastSyncedCloudIv: lastAppliedCloudIv,
    remoteUpdatedAtMs,
    lastAppliedRemoteAtMs,
  });

  if (source === "realtime") {
    if (!cloudMoved) {
      return { apply: false, reason: "already_equal" };
    }
    return { apply: true, reason: "realtime_remote_update" };
  }

  // `auto_pull` (initial hydrate, tab wake, or reconnect)
  if (!hasUnpushedLocalEdits) {
    return { apply: true, reason: "clean_local_pull" };
  }

  if (!cloudMoved) {
    return { apply: false, reason: "local_offline_edit_newer" };
  }

  const localUpdatedMs = Date.parse(localState.updatedAt) || 0;
  const remoteUpdatedMs = Date.parse(remoteState.updatedAt) || 0;
  if (remoteUpdatedMs >= localUpdatedMs) {
    return { apply: true, reason: "remote_newer_timestamp" };
  }

  return { apply: false, reason: "local_offline_edit_newer" };
}
