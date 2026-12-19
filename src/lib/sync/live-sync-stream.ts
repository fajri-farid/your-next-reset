import type { AppStateV1 } from "@/features/accounts/types";
import { getStreamIdentityKey } from "./live-sync-helpers";
import type { LiveSyncDeps } from "./live-sync-types";
import type { SyncSession } from "./types";

interface StreamHandlers {
  onRemoteState: (
    session: SyncSession,
    remoteState: AppStateV1,
    remoteUpdatedAtMs: number,
    remoteIv: string,
  ) => void;
  onDecryptError: () => void;
  onConnectionError: () => void;
  onConnected: () => void;
}

/**
 * Manages the single Firestore `onSnapshot` subscription for a Live Sync room.
 * Keyed strictly by room identity (`roomId`, `secretKey`, `deviceId`) so routine
 * checkpoint updates never tear down and recreate the live stream.
 */
export class LiveSyncStreamManager {
  private unsubscribe: (() => void) | null = null;
  private activeKey: string | null = null;
  private epoch = 0;
  private dead = false;
  private paused = false;

  constructor(
    private readonly deps: LiveSyncDeps,
    private readonly handlers: StreamHandlers,
  ) {}

  isDead(): boolean {
    return this.dead;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.stop();
  }

  clearDead(): void {
    this.dead = false;
  }

  /** Starts or keeps the room stream running unless paused or already healthy. */
  ensure(session: SyncSession | null, configured: boolean, forceRestart = false): void {
    const nextKey = getStreamIdentityKey(session);
    if (!configured || !session || !nextKey || this.paused) {
      this.stop();
      return;
    }
    if (!forceRestart && this.activeKey === nextKey && !this.dead) {
      return;
    }

    this.stop();
    this.activeKey = nextKey;
    this.dead = false;
    const epoch = ++this.epoch;

    void this.deps
      .subscribeRoom(session, session.deviceId, {
        onRemoteState: (remoteState, remoteUpdatedAtMs, remoteIv) => {
          if (epoch !== this.epoch) return;
          this.handlers.onRemoteState(
            session,
            remoteState,
            remoteUpdatedAtMs,
            remoteIv,
          );
        },
        onDecryptError: () => {
          if (epoch !== this.epoch) return;
          this.dead = true;
          this.handlers.onDecryptError();
        },
        onConnectionError: () => {
          if (epoch !== this.epoch) return;
          this.dead = true;
          this.handlers.onConnectionError();
        },
      })
      .then((unsub) => {
        if (epoch !== this.epoch) {
          unsub();
          return;
        }
        this.unsubscribe = unsub;
        this.handlers.onConnected();
      })
      .catch(() => {
        if (epoch !== this.epoch) return;
        this.dead = true;
        this.handlers.onConnectionError();
      });
  }

  /** Stops the active stream and invalidates any pending async subscribe resolution. */
  stop(): void {
    this.epoch += 1;
    this.activeKey = null;
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  reset(): void {
    this.paused = false;
    this.dead = false;
    this.stop();
  }
}
