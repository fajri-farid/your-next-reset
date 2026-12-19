import type { AppStateV1 } from "@/features/accounts/types";
import type {
  RoomFetchResult,
  RoomSubscriptionCallbacks,
  RoomWriteResult,
} from "./firestore-room";
import type { RemoteSyncSource } from "./reconcile";
import type {
  PendingJoinConflict,
  SyncActivity,
  SyncCredentials,
  SyncSession,
  SyncStatus,
  SyncTimestamps,
} from "./types";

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

/**
 * Immutable UI snapshot exposed by `LiveSyncCoordinator` for `useSyncExternalStore`.
 */
export interface LiveSyncSnapshot {
  configured: boolean;
  session: SyncSession | null;
  status: SyncStatus;
  syncActivity: SyncActivity | null;
  syncTimestamps: SyncTimestamps;
  pendingConflict: PendingJoinConflict | null;
  pendingPocketPull: PendingPocketPullConflict | null;
}

/** Host callbacks invoked when Live Sync replaces state or notifies the UI. */
export interface LiveSyncCallbacks {
  replaceState: (next: AppStateV1) => void;
  onRemoteUpdate?: () => void;
  onPairedFromLink?: () => void;
  onConflictDetected?: () => void;
}

export interface SyncSessionCheckpointInput {
  lastSyncedStateUpdatedAt?: string | null;
  lastSyncedFingerprint?: string | null;
  lastSyncedCloudIv?: string | null;
  lastCloudUpdatedAtMs?: number | null;
  lastPushedAtMs?: number | null;
  lastSyncedAtMs?: number | null;
}

export interface SyncSessionCheckpointPatch {
  lastSyncedStateUpdatedAt: string;
  lastSyncedFingerprint?: string | null;
  lastSyncedCloudIv?: string | null;
  lastCloudUpdatedAtMs: number;
  lastPushedAtMs?: number | null;
  lastSyncedAtMs?: number | null;
}

/**
 * Mutable tracking state shared between `LiveSyncCoordinator` and its
 * extracted reconciliation / transport helpers.
 */
export interface LiveSyncTrackingState {
  cloudVerified: boolean;
  autoPushBlockedByConflict: boolean;
  reconcileSeq: number;
  lastAppliedRemoteUpdatedAt: string | null;
  lastPushedUpdatedAt: string | null;
  lastSyncedFingerprint: string | null;
  lastAppliedRemoteAtMs: number | null;
  lastAppliedCloudIv: string | null;
  needsRetryPush: boolean;
}

/**
 * Injectable transport, storage, and environment dependencies for `LiveSyncCoordinator`
 * so production uses browser/Firebase APIs while unit tests run deterministically in Node.
 */
export interface LiveSyncDeps {
  isConfigured: () => boolean;
  generateCredentials: () => SyncCredentials;
  fetchRoom: (credentials: SyncCredentials) => Promise<RoomFetchResult>;
  writeRoom: (
    credentials: SyncCredentials,
    state: AppStateV1,
    deviceId: string,
    minUpdatedAtMs?: number | null,
  ) => Promise<RoomWriteResult>;
  subscribeRoom: (
    credentials: SyncCredentials,
    deviceId: string,
    callbacks: RoomSubscriptionCallbacks,
  ) => Promise<() => void>;
  parsePairingInput: (raw: string) => SyncCredentials | null;
  readPairingHash: () => SyncCredentials | null;
  clearPairingHash: () => void;
  loadSession: () => SyncSession | null;
  saveSession: (
    credentials: SyncCredentials,
    checkpoint?: SyncSessionCheckpointInput,
  ) => SyncSession;
  updateSessionCheckpoint: (
    session: SyncSession,
    checkpoint: SyncSessionCheckpointPatch,
  ) => SyncSession;
  clearSession: () => void;
  now: () => number;
  isOffline: () => boolean;
  isDocumentHidden: () => boolean;
  isDocumentFocused: () => boolean;
  setTimer: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer: (id: ReturnType<typeof setTimeout>) => void;
}

/**
 * Internal coordinator interface passed to extracted command handlers so command logic
 * stays modular without leaking private fields to external callers.
 */
export interface LiveSyncCommandContext {
  readonly deps: LiveSyncDeps;
  getSnapshot(): LiveSyncSnapshot;
  getLocalState(): AppStateV1;
  replaceLocalState(next: AppStateV1): void;
  notifyConflictDetected(): void;
  patchSnapshot(patch: Partial<LiveSyncSnapshot>): void;
  isSessionCurrent(session: SyncSession): boolean;
  hasPendingLocalEdits(
    activeSession: SyncSession,
    localState: AppStateV1,
    hadPendingTimer?: boolean,
  ): boolean;
  clearPendingPushTimer(): boolean;
  clearAllTimers(): void;
  markCloudVerified(): void;
  setAutoPushBlocked(blocked: boolean): void;
  setNeedsRetryPush(needsRetry: boolean): void;
  getLastAppliedRemoteAtMs(): number | null;
  getLastAppliedCloudIv(): string | null;
  recordCheckpoint(
    activeSession: SyncSession,
    params: {
      state: AppStateV1;
      cloudUpdatedAtMs: number;
      cloudIv?: string | null;
      sentAtMs?: number;
      syncedAtMs: number;
    },
  ): void;
  activateAndApplyRemote(
    credentials: SyncCredentials,
    remoteState: AppStateV1,
    cloudMs: number,
    remoteIv: string | null,
  ): void;
  activateAndPushLocal(
    credentials: SyncCredentials,
    targetState: AppStateV1,
    options?: { rollbackOnFailure?: boolean },
  ): Promise<boolean>;
  applyRemoteSnapshot(
    activeSession: SyncSession,
    remoteState: AppStateV1,
    remoteUpdatedAtMs: number,
    remoteIv: string | null,
    source: RemoteSyncSource,
  ): "applied" | "up_to_date" | "kept_local";
  pushStateToRoom(
    activeSession: SyncSession,
    targetState: AppStateV1,
    options: { showSyncingImmediately: boolean; forceWrite?: boolean },
  ): Promise<ManualPushOutcome>;
  reviveStreamIfNeeded(): void;
  resetInternalState(): void;
  setLastPushedUpdatedAt(iso: string | null): void;
}
