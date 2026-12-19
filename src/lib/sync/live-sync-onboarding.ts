import type { AppStateV1 } from "@/features/accounts/types";
import { resolveCloudTimestampMs } from "./live-sync-helpers";
import type {
  JoinRoomOutcome,
  LiveSyncCommandContext,
} from "./live-sync-types";
import { areSyncedStatesEqual } from "./reconcile";
import type { SyncCredentials } from "./types";

/** Creates a brand-new anonymous E2EE sync room and pushes the current local state. */
export async function runEnableLiveSync(
  ctx: LiveSyncCommandContext,
): Promise<boolean> {
  if (!ctx.getSnapshot().configured) return false;
  ctx.patchSnapshot({ status: "connecting" });
  const credentials = ctx.deps.generateCredentials();
  return ctx.activateAndPushLocal(credentials, ctx.getLocalState(), {
    rollbackOnFailure: true,
  });
}

/** Joins an existing room (or initializes an empty room) using validated credentials. */
export async function runJoinWithCredentials(
  ctx: LiveSyncCommandContext,
  credentials: SyncCredentials,
): Promise<JoinRoomOutcome> {
  if (!ctx.getSnapshot().configured) return "unconfigured";
  ctx.patchSnapshot({ status: "connecting" });

  try {
    const fetched = await ctx.deps.fetchRoom(credentials);
    if (fetched.decryptFailed) {
      ctx.patchSnapshot({
        status: ctx.getSnapshot().session ? "synced" : "local",
      });
      return "decrypt_failed";
    }

    const localState = ctx.getLocalState();
    if (fetched.exists && fetched.state) {
      const localHasAccounts = localState.accounts.length > 0;
      const remoteHasAccounts = fetched.state.accounts.length > 0;
      const differs = !areSyncedStatesEqual(localState, fetched.state);

      if (localHasAccounts && remoteHasAccounts && differs) {
        ctx.patchSnapshot({
          pendingConflict: {
            credentials,
            remoteState: fetched.state,
            localState,
          },
          status: ctx.getSnapshot().session ? "synced" : "local",
        });
        ctx.notifyConflictDetected();
        return "conflict";
      }

      const cloudMs = resolveCloudTimestampMs(
        fetched.updatedAtMs,
        fetched.state,
        ctx.deps.now(),
      );
      ctx.activateAndApplyRemote(credentials, fetched.state, cloudMs, fetched.iv);
      return "joined";
    }

    const ok = await ctx.activateAndPushLocal(credentials, localState, {
      rollbackOnFailure: true,
    });
    return ok ? "joined" : "error";
  } catch {
    ctx.patchSnapshot({ status: ctx.deps.isOffline() ? "offline" : "error" });
    return "error";
  }
}

/** Resolves an initial join conflict by keeping either cloud or local accounts. */
export async function runResolveConflict(
  ctx: LiveSyncCommandContext,
  choice: "use_remote" | "use_local" | "cancel",
): Promise<boolean> {
  const conflict = ctx.getSnapshot().pendingConflict;
  ctx.patchSnapshot({ pendingConflict: null });
  if (!conflict || choice === "cancel") return false;

  ctx.patchSnapshot({ status: "connecting" });
  try {
    if (choice === "use_remote") {
      const fetched = await ctx.deps.fetchRoom(conflict.credentials);
      const useFetched =
        fetched.exists && !fetched.decryptFailed && Boolean(fetched.state);
      const remoteTarget = useFetched ? fetched.state! : conflict.remoteState;
      const cloudMs = resolveCloudTimestampMs(
        useFetched ? fetched.updatedAtMs : null,
        remoteTarget,
        ctx.deps.now(),
      );
      ctx.activateAndApplyRemote(
        conflict.credentials,
        remoteTarget,
        cloudMs,
        useFetched ? fetched.iv : null,
      );
      return true;
    }

    const refreshedLocal: AppStateV1 = {
      ...ctx.getLocalState(),
      updatedAt: new Date(ctx.deps.now()).toISOString(),
    };
    ctx.replaceLocalState(refreshedLocal);
    return ctx.activateAndPushLocal(conflict.credentials, refreshedLocal, {
      rollbackOnFailure: true,
    });
  } catch {
    ctx.patchSnapshot({ status: ctx.deps.isOffline() ? "offline" : "error" });
    return false;
  }
}

/** Disconnects from the active sync room and clears local sync session metadata. */
export function runDisconnect(ctx: LiveSyncCommandContext): void {
  ctx.clearAllTimers();
  ctx.deps.clearSession();
  ctx.resetInternalState();
  ctx.patchSnapshot({
    session: null,
    pendingConflict: null,
    pendingPocketPull: null,
    syncActivity: null,
    syncTimestamps: { lastSentAt: null, lastSyncedAt: null },
    status: ctx.getSnapshot().configured ? "local" : "unconfigured",
  });
}
