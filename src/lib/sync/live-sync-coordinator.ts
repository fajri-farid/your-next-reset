import type { AppStateV1 } from "@/features/accounts/types";
import { attachLiveSyncBrowserLifecycle } from "./live-sync-browser";
import {
  runConfirmPocketPull,
  runPullForPocket,
  runPullFromRoom,
  runPushNow,
  runSyncNow,
} from "./live-sync-commands";
import {
  buildSyncTimestamps,
  createDefaultLiveSyncDeps,
  hasPendingLocalEdits,
  PUSH_DEBOUNCE_MS,
  UNFOCUSED_TAB_EXTRA_DEBOUNCE_MS,
} from "./live-sync-helpers";
import {
  runDisconnect,
  runEnableLiveSync,
  runJoinWithCredentials,
  runResolveConflict,
} from "./live-sync-onboarding";
import {
  applyRemoteRoomSnapshot,
  pushLocalStateToRoom,
  reconcileCloudRoom,
  type ReconcileOpsHost,
} from "./live-sync-reconcile-ops";
import { LiveSyncStreamManager } from "./live-sync-stream";
import type {
  JoinRoomOutcome,
  LiveSyncCallbacks,
  LiveSyncDeps,
  LiveSyncSnapshot,
  LiveSyncTrackingState,
  ManualPullOutcome,
  ManualPushOutcome,
  ManualSyncOutcome,
  PocketPullConfirmResolution,
  PocketPullOutcome,
  SyncSessionCheckpointInput,
} from "./live-sync-types";
import {
  computeSyncedPayloadFingerprint,
  hasUnsyncedPayloadChanges,
  mergeRemoteStatePreservingSelection,
  type RemoteSyncSource,
} from "./reconcile";
import type { SyncCredentials, SyncSession } from "./types";

function createInitialTrackingState(): LiveSyncTrackingState {
  return {
    cloudVerified: false,
    autoPushBlockedByConflict: false,
    reconcileSeq: 0,
    lastAppliedRemoteUpdatedAt: null,
    lastPushedUpdatedAt: null,
    lastSyncedFingerprint: null,
    lastAppliedRemoteAtMs: null,
    lastAppliedCloudIv: null,
    needsRetryPush: false,
  };
}

/**
 * Framework-independent coordinator for anonymous E2EE Live Sync over Firestore.
 *
 * Implements `useSyncExternalStore` snapshot semantics while delegating stream wiring,
 * browser events, reconciliation, and user commands to focused sibling modules.
 */
export class LiveSyncCoordinator implements ReconcileOpsHost {
  readonly deps: LiveSyncDeps;
  readonly tracking: LiveSyncTrackingState = createInitialTrackingState();

  private readonly stream: LiveSyncStreamManager;
  private readonly listeners = new Set<() => void>();
  private callbacks: LiveSyncCallbacks;
  private localState: AppStateV1;
  private hydrated = false;
  private storagePaused = false;
  private initStarted = false;
  private snapshot: LiveSyncSnapshot;
  private pendingPushTimer: ReturnType<typeof setTimeout> | null = null;
  private detachLifecycle: (() => void) | null = null;

  constructor(
    initialState: AppStateV1,
    callbacks: LiveSyncCallbacks,
    deps: LiveSyncDeps = createDefaultLiveSyncDeps(),
  ) {
    this.localState = initialState;
    this.callbacks = callbacks;
    this.deps = deps;
    const configured = deps.isConfigured();
    this.snapshot = {
      configured,
      session: null,
      status: configured ? "local" : "unconfigured",
      syncActivity: null,
      syncTimestamps: { lastSentAt: null, lastSyncedAt: null },
      pendingConflict: null,
      pendingPocketPull: null,
    };
    this.stream = new LiveSyncStreamManager(deps, {
      onRemoteState: (session, state, updatedAtMs, iv) => {
        const active = this.snapshot.session ?? session;
        this.applyRemoteSnapshot(active, state, updatedAtMs, iv, "realtime");
      },
      onDecryptError: () => this.patchSnapshot({ status: "error" }),
      onConnectionError: () =>
        this.patchSnapshot({ status: this.deps.isOffline() ? "offline" : "error" }),
      onConnected: () => {
        if (this.snapshot.status === "connecting" && this.tracking.cloudVerified) {
          this.patchSnapshot({ status: "synced" });
        }
      },
    });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): LiveSyncSnapshot => this.snapshot;
  getLocalState = (): AppStateV1 => this.localState;

  setCallbacks(callbacks: LiveSyncCallbacks): void {
    this.callbacks = callbacks;
  }

  /** Receives the latest app state and schedules a coalesced push when verified. */
  syncLocalState(nextState: AppStateV1, hydrated: boolean): void {
    this.localState = nextState;
    this.hydrated = hydrated;
    this.storagePaused = !hydrated && this.initStarted;
    if (!hydrated) this.clearPendingPushTimer();
    if (hydrated && !this.initStarted) {
      this.initStarted = true;
      this.initializeSession();
    }
    this.schedulePushIfNeeded(nextState);
  }

  /** Attaches cross-tab storage, online/offline, visibility, and pagehide listeners. */
  mountBrowserLifecycle(): () => void {
    if (!this.snapshot.configured) return () => undefined;
    this.detachLifecycle?.();
    if (this.snapshot.session && !this.stream.isPaused()) {
      this.stream.ensure(this.snapshot.session, this.snapshot.configured);
    }
    const cleanup = attachLiveSyncBrowserLifecycle(this.deps, {
      onCrossTabStorageChange: () => this.handleCrossTabStorageUpdate(),
      onOnline: () => this.handleOnline(),
      onOffline: () => this.patchSnapshot({ status: "offline" }),
      onFlushPendingPush: () => this.flushVerifiedPendingPush(),
      onPauseBackgroundStream: () => this.stream.setPaused(true),
      onWakeVisible: (_sleptMs, needsReconcile) => this.handleWakeVisible(needsReconcile),
      onUnmount: () => {
        this.flushVerifiedPendingPush();
        this.clearPendingPushTimer();
        this.stream.stop();
      },
    });
    this.detachLifecycle = cleanup;
    return () => {
      cleanup();
      if (this.detachLifecycle === cleanup) this.detachLifecycle = null;
    };
  }

  enableLiveSync = (): Promise<boolean> => runEnableLiveSync(this);

  joinRoomByInput = async (rawInput: string): Promise<JoinRoomOutcome> => {
    const parsed = this.deps.parsePairingInput(rawInput);
    return parsed ? runJoinWithCredentials(this, parsed) : "invalid_code";
  };

  resolveConflict = (choice: "use_remote" | "use_local" | "cancel"): Promise<boolean> =>
    runResolveConflict(this, choice);

  pullNow = (): Promise<ManualPullOutcome> => {
    const session = this.snapshot.session;
    if (!session) return Promise.resolve("error");
    this.clearPendingPushTimer();
    return runPullFromRoom(this, session, "manual_pull");
  };

  pushNow = (): Promise<ManualPushOutcome> => runPushNow(this);
  pullForPocket = (): Promise<PocketPullOutcome> => runPullForPocket(this);
  confirmPocketPull = (choice: "pull" | "push" | "cancel"): Promise<PocketPullConfirmResolution> =>
    runConfirmPocketPull(this, choice);
  syncNow = (): Promise<ManualSyncOutcome> => runSyncNow(this);

  disconnect = (): void => {
    this.stream.reset();
    runDisconnect(this);
  };

  reconcileWithCloud(activeSession: SyncSession): Promise<void> {
    return reconcileCloudRoom(this, activeSession);
  }

  replaceLocalState(next: AppStateV1): void {
    this.localState = next;
    this.callbacks.replaceState(next);
  }

  notifyConflictDetected(): void {
    this.callbacks.onConflictDetected?.();
  }

  notifyRemoteUpdate(): void {
    this.callbacks.onRemoteUpdate?.();
  }

  patchSnapshot(patch: Partial<LiveSyncSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }

  isSessionCurrent(activeSession: SyncSession): boolean {
    return this.snapshot.session?.roomId === activeSession.roomId;
  }

  hasPendingLocalEdits(
    activeSession: SyncSession,
    localState: AppStateV1,
    hadPendingTimer = false,
  ): boolean {
    return hasPendingLocalEdits({
      localState,
      session: activeSession,
      inMemoryLastSyncedFingerprint: this.tracking.lastSyncedFingerprint,
      needsRetryPush: this.tracking.needsRetryPush,
      autoPushBlockedByConflict: this.tracking.autoPushBlockedByConflict,
      hadPendingTimer,
    });
  }

  clearPendingPushTimer(): boolean {
    if (this.pendingPushTimer === null) return false;
    this.deps.clearTimer(this.pendingPushTimer);
    this.pendingPushTimer = null;
    return true;
  }

  clearAllTimers(): void {
    this.clearPendingPushTimer();
  }

  markCloudVerified(): void {
    this.tracking.cloudVerified = true;
    this.schedulePushIfNeeded(this.localState);
  }

  setAutoPushBlocked(blocked: boolean): void {
    this.tracking.autoPushBlockedByConflict = blocked;
  }

  setNeedsRetryPush(needsRetry: boolean): void {
    this.tracking.needsRetryPush = needsRetry;
  }

  getLastAppliedRemoteAtMs(): number | null {
    return this.tracking.lastAppliedRemoteAtMs;
  }

  getLastAppliedCloudIv(): string | null {
    return this.tracking.lastAppliedCloudIv;
  }

  setLastPushedUpdatedAt(iso: string | null): void {
    this.tracking.lastPushedUpdatedAt = iso;
  }

  resetInternalState(): void {
    Object.assign(this.tracking, createInitialTrackingState());
  }

  reviveStreamIfNeeded(): void {
    if (this.stream.isDead() || this.stream.isPaused()) {
      this.stream.setPaused(false);
      this.stream.ensure(this.snapshot.session, this.snapshot.configured, true);
    }
  }

  reviveDeadStream(): void {
    if (this.stream.isDead()) {
      this.stream.ensure(this.snapshot.session, this.snapshot.configured, true);
    }
  }

  recordCheckpoint(
    activeSession: SyncSession,
    params: {
      state: AppStateV1;
      cloudUpdatedAtMs: number;
      cloudIv?: string | null;
      sentAtMs?: number;
      syncedAtMs: number;
    },
  ): void {
    const fingerprint = computeSyncedPayloadFingerprint(params.state);
    const updated = this.deps.updateSessionCheckpoint(activeSession, {
      lastSyncedStateUpdatedAt: params.state.updatedAt,
      lastSyncedFingerprint: fingerprint,
      ...(params.cloudIv !== undefined ? { lastSyncedCloudIv: params.cloudIv } : {}),
      lastCloudUpdatedAtMs: params.cloudUpdatedAtMs,
      ...(params.sentAtMs !== undefined ? { lastPushedAtMs: params.sentAtMs } : {}),
      lastSyncedAtMs: params.syncedAtMs,
    });
    this.tracking.lastAppliedRemoteAtMs = params.cloudUpdatedAtMs;
    if (params.cloudIv) this.tracking.lastAppliedCloudIv = params.cloudIv;
    this.tracking.lastSyncedFingerprint = fingerprint;
    this.patchSnapshot({ session: updated, syncTimestamps: buildSyncTimestamps(updated) });
  }

  activateAndApplyRemote(
    credentials: SyncCredentials,
    remoteState: AppStateV1,
    cloudMs: number,
    remoteIv: string | null,
  ): void {
    const merged = mergeRemoteStatePreservingSelection(this.localState, remoteState);
    const fingerprint = computeSyncedPayloadFingerprint(merged);
    this.tracking.lastAppliedRemoteUpdatedAt = merged.updatedAt;
    this.tracking.lastPushedUpdatedAt = merged.updatedAt;
    this.tracking.lastAppliedRemoteAtMs = cloudMs;
    this.tracking.lastAppliedCloudIv = remoteIv;
    this.tracking.lastSyncedFingerprint = fingerprint;
    this.tracking.autoPushBlockedByConflict = false;
    this.replaceLocalState(merged);
    this.activateSession(credentials, {
      lastSyncedStateUpdatedAt: merged.updatedAt,
      lastSyncedFingerprint: fingerprint,
      lastSyncedCloudIv: remoteIv,
      lastCloudUpdatedAtMs: cloudMs,
      lastPushedAtMs: null,
      lastSyncedAtMs: this.deps.now(),
    });
    this.markCloudVerified();
    this.patchSnapshot({
      syncActivity: { kind: "pulled", cloudUpdatedAt: new Date(cloudMs) },
      status: "synced",
    });
  }

  async activateAndPushLocal(
    credentials: SyncCredentials,
    targetState: AppStateV1,
    options?: { rollbackOnFailure?: boolean },
  ): Promise<boolean> {
    // Defer starting `onSnapshot` until the initial write succeeds so joining an
    // existing room with `use_local` cannot receive and apply the stale cloud doc first.
    const saved = this.activateSession(credentials, undefined, {
      startStream: false,
    });
    try {
      const written = await this.deps.writeRoom(saved, targetState, saved.deviceId);
      if (!this.isSessionCurrent(saved)) return false;
      this.tracking.lastPushedUpdatedAt = targetState.updatedAt;
      this.tracking.autoPushBlockedByConflict = false;
      this.recordCheckpoint(saved, {
        state: targetState,
        cloudUpdatedAtMs: written.updatedAtMs,
        cloudIv: written.iv,
        sentAtMs: written.updatedAtMs,
        syncedAtMs: written.updatedAtMs,
      });
      this.markCloudVerified();
      this.stream.ensure(this.snapshot.session, this.snapshot.configured);
      this.patchSnapshot({
        syncActivity: { kind: "pushed", cloudUpdatedAt: new Date(written.updatedAtMs) },
        status: "synced",
      });
      return true;
    } catch {
      if (options?.rollbackOnFailure) {
        this.stream.reset();
        this.deps.clearSession();
        this.patchSnapshot({
          session: null,
          status: this.deps.isOffline() ? "offline" : "error",
        });
      } else {
        this.patchSnapshot({ status: this.deps.isOffline() ? "offline" : "error" });
      }
      return false;
    }
  }

  applyRemoteSnapshot(
    activeSession: SyncSession,
    remoteState: AppStateV1,
    remoteUpdatedAtMs: number,
    remoteIv: string | null,
    source: RemoteSyncSource,
  ): "applied" | "up_to_date" | "kept_local" {
    if (this.storagePaused) return "kept_local";
    return applyRemoteRoomSnapshot(
      this,
      activeSession,
      remoteState,
      remoteUpdatedAtMs,
      remoteIv,
      source,
    );
  }

  pushStateToRoom(
    activeSession: SyncSession,
    targetState: AppStateV1,
    options: { showSyncingImmediately: boolean; forceWrite?: boolean },
  ): Promise<ManualPushOutcome> {
    return pushLocalStateToRoom(this, activeSession, targetState, options);
  }

  private activateSession(
    credentials: SyncCredentials,
    checkpoint?: SyncSessionCheckpointInput,
    options?: { startStream?: boolean },
  ): SyncSession {
    this.initStarted = true;
    const saved = this.deps.saveSession(credentials, checkpoint);
    this.patchSnapshot({ session: saved, syncTimestamps: buildSyncTimestamps(saved) });
    if (options?.startStream !== false) {
      this.stream.ensure(saved, this.snapshot.configured);
    }
    return saved;
  }

  private initializeSession(): void {
    const hashCreds = this.deps.readPairingHash();
    if (hashCreds) {
      this.deps.clearPairingHash();
      if (!this.snapshot.configured) return;
      void runJoinWithCredentials(this, hashCreds).then((outcome) => {
        if (outcome === "joined") this.callbacks.onPairedFromLink?.();
      });
      return;
    }

    if (!this.snapshot.configured) return;
    const saved = this.deps.loadSession();
    if (!saved) return;

    this.tracking.cloudVerified = false;
    this.tracking.autoPushBlockedByConflict = false;
    this.tracking.lastAppliedRemoteAtMs = saved.lastCloudUpdatedAtMs ?? null;
    this.tracking.lastAppliedCloudIv = saved.lastSyncedCloudIv ?? null;
    this.tracking.lastSyncedFingerprint = saved.lastSyncedFingerprint ?? null;

    if (!hasUnsyncedPayloadChanges({ localState: this.localState, session: saved })) {
      this.tracking.lastAppliedRemoteUpdatedAt = this.localState.updatedAt;
      this.tracking.lastPushedUpdatedAt = this.localState.updatedAt;
      if (!this.tracking.lastSyncedFingerprint) {
        this.tracking.lastSyncedFingerprint = computeSyncedPayloadFingerprint(this.localState);
      }
    }

    this.patchSnapshot({
      session: saved,
      syncTimestamps: buildSyncTimestamps(saved, true),
      syncActivity: saved.lastCloudUpdatedAtMs
        ? { kind: "up_to_date", cloudUpdatedAt: new Date(saved.lastCloudUpdatedAtMs) }
        : null,
      status: this.deps.isOffline() ? "offline" : "connecting",
    });
    this.stream.ensure(saved, this.snapshot.configured);
    void this.reconcileWithCloud(saved);
  }

  private handleCrossTabStorageUpdate(): void {
    const prevRoomId = this.snapshot.session?.roomId ?? null;
    const reloaded = this.deps.loadSession();
    if (!reloaded) {
      this.clearPendingPushTimer();
      this.stream.reset();
      this.resetInternalState();
      this.patchSnapshot({
        session: null,
        syncActivity: null,
        syncTimestamps: { lastSentAt: null, lastSyncedAt: null },
        status: "local",
      });
      return;
    }

    if (reloaded.lastSyncedCloudIv) this.tracking.lastAppliedCloudIv = reloaded.lastSyncedCloudIv;
    if (reloaded.lastCloudUpdatedAtMs) this.tracking.lastAppliedRemoteAtMs = reloaded.lastCloudUpdatedAtMs;
    if (reloaded.lastSyncedFingerprint) this.tracking.lastSyncedFingerprint = reloaded.lastSyncedFingerprint;
    if (reloaded.lastSyncedStateUpdatedAt) {
      this.tracking.lastAppliedRemoteUpdatedAt = reloaded.lastSyncedStateUpdatedAt;
      this.tracking.lastPushedUpdatedAt = reloaded.lastSyncedStateUpdatedAt;
    }
    this.patchSnapshot({ session: reloaded, syncTimestamps: buildSyncTimestamps(reloaded) });
    this.stream.ensure(reloaded, this.snapshot.configured);

    if (reloaded.roomId !== prevRoomId) {
      this.tracking.cloudVerified = false;
      void this.reconcileWithCloud(reloaded);
      return;
    }

    if (
      this.pendingPushTimer !== null &&
      reloaded.lastSyncedFingerprint &&
      computeSyncedPayloadFingerprint(this.localState) === reloaded.lastSyncedFingerprint
    ) {
      this.clearPendingPushTimer();
      this.tracking.needsRetryPush = false;
      this.tracking.autoPushBlockedByConflict = false;
    }
  }

  private handleOnline(): void {
    const active = this.snapshot.session;
    if (!active) return;
    this.stream.setPaused(false);
    this.stream.clearDead();
    this.tracking.cloudVerified = false;
    this.stream.ensure(active, this.snapshot.configured, true);
    void this.reconcileWithCloud(active);
  }

  private handleWakeVisible(needsReconcileFromSleep: boolean): void {
    const active = this.snapshot.session;
    if (!active) return;
    if (this.deps.isOffline()) {
      this.patchSnapshot({ status: "offline" });
      return;
    }
    const wasPaused = this.stream.isPaused();
    const wasDead = this.stream.isDead();
    const shouldReconcile =
      wasPaused || wasDead || !this.tracking.cloudVerified || needsReconcileFromSleep;

    this.stream.setPaused(false);
    this.stream.clearDead();
    this.stream.ensure(active, this.snapshot.configured, wasDead || needsReconcileFromSleep);

    if (shouldReconcile) {
      this.clearPendingPushTimer();
      this.tracking.cloudVerified = false;
      void this.reconcileWithCloud(active);
    } else if (
      this.tracking.needsRetryPush &&
      this.tracking.cloudVerified &&
      !this.tracking.autoPushBlockedByConflict
    ) {
      void this.pushStateToRoom(active, this.localState, { showSyncingImmediately: false });
    }
  }

  private schedulePushIfNeeded(state: AppStateV1): void {
    const session = this.snapshot.session;
    if (!this.snapshot.configured || !this.hydrated || !session) return;
    if (!this.tracking.cloudVerified || this.tracking.autoPushBlockedByConflict) return;
    if (state.updatedAt === this.tracking.lastAppliedRemoteUpdatedAt) return;
    if (state.updatedAt === this.tracking.lastPushedUpdatedAt) return;

    const fingerprint = computeSyncedPayloadFingerprint(state);
    if (
      this.tracking.lastSyncedFingerprint !== null &&
      fingerprint === this.tracking.lastSyncedFingerprint
    ) {
      this.tracking.lastPushedUpdatedAt = state.updatedAt;
      return;
    }

    this.clearPendingPushTimer();
    const delayMs = this.deps.isDocumentFocused()
      ? PUSH_DEBOUNCE_MS
      : PUSH_DEBOUNCE_MS + UNFOCUSED_TAB_EXTRA_DEBOUNCE_MS;

    this.pendingPushTimer = this.deps.setTimer(() => {
      this.pendingPushTimer = null;
      const active = this.snapshot.session;
      if (!active || !this.tracking.cloudVerified || this.tracking.autoPushBlockedByConflict) return;
      void this.pushStateToRoom(active, this.localState, { showSyncingImmediately: false });
    }, delayMs);
  }

  private flushVerifiedPendingPush(): void {
    if (!this.clearPendingPushTimer()) return;
    const active = this.snapshot.session;
    if (
      !this.snapshot.configured ||
      !active ||
      !this.tracking.cloudVerified ||
      this.tracking.autoPushBlockedByConflict
    ) {
      return;
    }
    void this.pushStateToRoom(active, this.localState, { showSyncingImmediately: false });
  }
}
