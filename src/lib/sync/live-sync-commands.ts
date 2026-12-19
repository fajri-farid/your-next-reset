import type { AppStateV1 } from "@/features/accounts/types";
import { resolveCloudTimestampMs } from "./live-sync-helpers";
import type {
  LiveSyncCommandContext,
  ManualPullOutcome,
  ManualPushOutcome,
  ManualSyncOutcome,
  PocketPullConfirmResolution,
  PocketPullOutcome,
} from "./live-sync-types";
import {
  decidePocketPullAction,
  decideTwoWaySyncAction,
  type RemoteSyncSource,
} from "./reconcile";
import type { SyncSession } from "./types";

/** Fetches the latest encrypted snapshot from Firestore and applies it locally. */
export async function runPullFromRoom(
  ctx: LiveSyncCommandContext,
  activeSession: SyncSession,
  source: Exclude<RemoteSyncSource, "realtime">,
): Promise<ManualPullOutcome> {
  if (!ctx.getSnapshot().configured) return "error";
  if (ctx.deps.isOffline()) {
    ctx.patchSnapshot({ status: "offline" });
    return "offline";
  }

  if (source === "manual_pull") ctx.patchSnapshot({ status: "syncing" });

  try {
    const fetched = await ctx.deps.fetchRoom(activeSession);
    if (!ctx.isSessionCurrent(activeSession)) return "error";
    if (fetched.decryptFailed) {
      ctx.patchSnapshot({ status: "error" });
      return "decrypt_failed";
    }
    if (!fetched.exists || !fetched.state) {
      ctx.markCloudVerified();
      ctx.patchSnapshot({ status: "synced" });
      return "empty";
    }

    const cloudMs = resolveCloudTimestampMs(
      fetched.updatedAtMs,
      fetched.state,
      ctx.deps.now(),
    );
    const outcome = ctx.applyRemoteSnapshot(
      activeSession,
      fetched.state,
      cloudMs,
      fetched.iv,
      source,
    );
    ctx.markCloudVerified();
    ctx.reviveStreamIfNeeded();
    return outcome === "applied" ? "pulled" : "up_to_date";
  } catch {
    const offline = ctx.deps.isOffline();
    if (ctx.isSessionCurrent(activeSession)) {
      ctx.patchSnapshot({ status: offline ? "offline" : "error" });
    }
    return offline ? "offline" : "error";
  }
}

/** Force-pushes the current local state to Firestore with a fresh timestamp. */
export async function runPushNow(
  ctx: LiveSyncCommandContext,
): Promise<ManualPushOutcome> {
  const activeSession = ctx.getSnapshot().session;
  if (!activeSession) return "error";
  ctx.clearPendingPushTimer();

  ctx.setAutoPushBlocked(false);
  ctx.markCloudVerified();
  const refreshedLocal: AppStateV1 = {
    ...ctx.getLocalState(),
    updatedAt: new Date(ctx.deps.now()).toISOString(),
  };
  ctx.setLastPushedUpdatedAt(refreshedLocal.updatedAt);
  ctx.replaceLocalState(refreshedLocal);
  return ctx.pushStateToRoom(activeSession, refreshedLocal, {
    showSyncingImmediately: true,
    forceWrite: true,
  });
}

/**
 * Pull-only refresh for `/pocket`: pulls immediately when local edits are clean,
 * or surfaces `pendingPocketPull` (`"confirm_needed"`) when local edits would be overwritten.
 */
export async function runPullForPocket(
  ctx: LiveSyncCommandContext,
): Promise<PocketPullOutcome> {
  const activeSession = ctx.getSnapshot().session;
  if (!ctx.getSnapshot().configured || !activeSession) return "not_connected";
  if (ctx.deps.isOffline()) {
    ctx.patchSnapshot({ status: "offline" });
    return "offline";
  }

  const hadPendingTimer = ctx.clearPendingPushTimer();
  ctx.patchSnapshot({ status: "syncing" });

  try {
    const fetched = await ctx.deps.fetchRoom(activeSession);
    if (!ctx.isSessionCurrent(activeSession)) return "not_connected";
    if (fetched.decryptFailed) {
      ctx.patchSnapshot({ status: "error" });
      return "decrypt_failed";
    }
    if (!fetched.exists || !fetched.state) {
      ctx.markCloudVerified();
      ctx.patchSnapshot({ status: "synced" });
      ctx.reviveStreamIfNeeded();
      return "up_to_date";
    }

    const localState = ctx.getLocalState();
    const cloudMs = resolveCloudTimestampMs(
      fetched.updatedAtMs,
      fetched.state,
      ctx.deps.now(),
    );
    const hasUnpushed = ctx.hasPendingLocalEdits(
      activeSession,
      localState,
      hadPendingTimer,
    );
    const pocketAction = decidePocketPullAction({
      localState,
      remoteState: fetched.state,
      hasUnpushedLocalEdits: hasUnpushed,
    });

    if (pocketAction === "up_to_date") {
      ctx.setNeedsRetryPush(false);
      ctx.setAutoPushBlocked(false);
      ctx.patchSnapshot({ pendingPocketPull: null });
      ctx.recordCheckpoint(activeSession, {
        state: localState,
        cloudUpdatedAtMs: cloudMs,
        cloudIv: fetched.iv,
        syncedAtMs: ctx.deps.now(),
      });
      ctx.markCloudVerified();
      ctx.patchSnapshot({
        syncActivity: { kind: "up_to_date", cloudUpdatedAt: new Date(cloudMs) },
        status: "synced",
      });
      ctx.reviveStreamIfNeeded();
      return "up_to_date";
    }

    if (pocketAction === "pull") {
      ctx.applyRemoteSnapshot(
        activeSession,
        fetched.state,
        cloudMs,
        fetched.iv,
        "manual_pull",
      );
      ctx.markCloudVerified();
      ctx.reviveStreamIfNeeded();
      return "pulled";
    }

    ctx.setAutoPushBlocked(true);
    ctx.markCloudVerified();
    ctx.patchSnapshot({
      pendingPocketPull: {
        remoteState: fetched.state,
        remoteUpdatedAtMs: cloudMs,
        remoteIv: fetched.iv,
      },
      status: "synced",
    });
    ctx.reviveStreamIfNeeded();
    return "confirm_needed";
  } catch {
    const offline = ctx.deps.isOffline();
    if (ctx.isSessionCurrent(activeSession)) {
      ctx.patchSnapshot({ status: offline ? "offline" : "error" });
    }
    return offline ? "offline" : "error";
  }
}

/** Resolves a pending Pocket pull confirmation dialog (`pull`, `push`, or `cancel`). */
export async function runConfirmPocketPull(
  ctx: LiveSyncCommandContext,
  choice: "pull" | "push" | "cancel",
): Promise<PocketPullConfirmResolution> {
  const pending = ctx.getSnapshot().pendingPocketPull;
  ctx.patchSnapshot({ pendingPocketPull: null });
  if (!pending || choice === "cancel") return "cancelled";

  const activeSession = ctx.getSnapshot().session;
  if (!activeSession) return "error";

  if (choice === "pull") {
    ctx.applyRemoteSnapshot(
      activeSession,
      pending.remoteState,
      pending.remoteUpdatedAtMs,
      pending.remoteIv,
      "manual_pull",
    );
    ctx.setAutoPushBlocked(false);
    ctx.markCloudVerified();
    ctx.reviveStreamIfNeeded();
    return "pulled";
  }

  const pushOutcome = await runPushNow(ctx);
  if (pushOutcome === "pushed") return "pushed";
  return pushOutcome === "offline" ? "offline" : "error";
}

/** Runs an explicit two-way sync comparing cloud IV/timestamps against local unsynced edits. */
export async function runSyncNow(
  ctx: LiveSyncCommandContext,
): Promise<ManualSyncOutcome> {
  const activeSession = ctx.getSnapshot().session;
  if (!ctx.getSnapshot().configured || !activeSession) return "not_connected";
  if (ctx.deps.isOffline()) {
    ctx.patchSnapshot({ status: "offline" });
    return "offline";
  }

  const hadPendingTimer = ctx.clearPendingPushTimer();
  ctx.patchSnapshot({ status: "syncing" });

  try {
    const fetched = await ctx.deps.fetchRoom(activeSession);
    if (!ctx.isSessionCurrent(activeSession)) return "not_connected";
    if (fetched.decryptFailed) {
      ctx.patchSnapshot({ status: "error" });
      return "decrypt_failed";
    }

    const localState = ctx.getLocalState();
    const hasUnpushed = ctx.hasPendingLocalEdits(
      activeSession,
      localState,
      hadPendingTimer,
    );
    const remoteState = fetched.exists ? fetched.state : null;
    const cloudMs = remoteState
      ? resolveCloudTimestampMs(fetched.updatedAtMs, remoteState, ctx.deps.now())
      : null;

    const action = decideTwoWaySyncAction({
      localState,
      remoteState,
      remoteUpdatedAtMs: cloudMs,
      lastAppliedRemoteAtMs: ctx.getLastAppliedRemoteAtMs(),
      remoteIv: fetched.iv,
      lastSyncedCloudIv:
        ctx.getLastAppliedCloudIv() ?? activeSession.lastSyncedCloudIv,
      hasUnpushedLocalEdits: hasUnpushed,
    });

    if (action === "noop") {
      const syncedMs = cloudMs ?? ctx.deps.now();
      ctx.setAutoPushBlocked(false);
      ctx.recordCheckpoint(activeSession, {
        state: localState,
        cloudUpdatedAtMs: syncedMs,
        cloudIv: fetched.iv,
        syncedAtMs: ctx.deps.now(),
      });
      ctx.markCloudVerified();
      ctx.patchSnapshot({
        syncActivity: { kind: "up_to_date", cloudUpdatedAt: new Date(syncedMs) },
        status: "synced",
      });
      ctx.reviveStreamIfNeeded();
      return "up_to_date";
    }

    if (action === "pull" && remoteState) {
      ctx.applyRemoteSnapshot(
        activeSession,
        remoteState,
        cloudMs ?? ctx.deps.now(),
        fetched.iv,
        "manual_pull",
      );
      ctx.markCloudVerified();
      ctx.reviveStreamIfNeeded();
      return "pulled";
    }

    ctx.setAutoPushBlocked(false);
    ctx.markCloudVerified();
    const refreshedLocal: AppStateV1 = {
      ...localState,
      updatedAt: new Date(ctx.deps.now()).toISOString(),
    };
    ctx.setLastPushedUpdatedAt(refreshedLocal.updatedAt);
    ctx.replaceLocalState(refreshedLocal);
    const pushOutcome = await ctx.pushStateToRoom(activeSession, refreshedLocal, {
      showSyncingImmediately: true,
      forceWrite: true,
    });
    ctx.reviveStreamIfNeeded();
    return pushOutcome;
  } catch {
    const offline = ctx.deps.isOffline();
    if (ctx.isSessionCurrent(activeSession)) {
      ctx.patchSnapshot({ status: offline ? "offline" : "error" });
    }
    return offline ? "offline" : "error";
  }
}
