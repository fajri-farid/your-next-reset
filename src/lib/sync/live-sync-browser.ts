import {
  BACKGROUND_PAUSE_DELAY_MS,
  WAKE_RECONCILE_THRESHOLD_MS,
} from "./live-sync-helpers";
import type { LiveSyncDeps } from "./live-sync-types";
import { SYNC_SESSION_STORAGE_KEY } from "./session-storage";

export interface BrowserLifecycleHandlers {
  onCrossTabStorageChange: () => void;
  onOnline: () => void;
  onOffline: () => void;
  onFlushPendingPush: () => void;
  onPauseBackgroundStream: () => void;
  onWakeVisible: (sleptMs: number, needsReconcileFromSleep: boolean) => void;
  onUnmount: () => void;
}

/**
 * Wires window/document lifecycle listeners (`storage`, `online`, `offline`,
 * `visibilitychange`, `pagehide`) for `LiveSyncCoordinator` and returns a single teardown fn.
 */
export function attachLiveSyncBrowserLifecycle(
  deps: LiveSyncDeps,
  handlers: BrowserLifecycleHandlers,
): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  let hiddenAtMs: number | null = deps.isDocumentHidden() ? deps.now() : null;
  let pauseTimer: ReturnType<typeof setTimeout> | null = null;

  const clearPauseTimer = () => {
    if (pauseTimer !== null) {
      deps.clearTimer(pauseTimer);
      pauseTimer = null;
    }
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === SYNC_SESSION_STORAGE_KEY) {
      handlers.onCrossTabStorageChange();
    }
  };

  const onOnline = () => {
    clearPauseTimer();
    handlers.onOnline();
  };

  const onOffline = () => handlers.onOffline();

  const onVisibility = () => {
    if (deps.isDocumentHidden()) {
      hiddenAtMs = deps.now();
      handlers.onFlushPendingPush();
      clearPauseTimer();
      pauseTimer = deps.setTimer(() => {
        pauseTimer = null;
        handlers.onPauseBackgroundStream();
      }, BACKGROUND_PAUSE_DELAY_MS);
      return;
    }

    const sleptMs = hiddenAtMs !== null ? deps.now() - hiddenAtMs : 0;
    hiddenAtMs = null;
    clearPauseTimer();
    handlers.onWakeVisible(sleptMs, sleptMs >= WAKE_RECONCILE_THRESHOLD_MS);
  };

  const onPageHide = () => handlers.onFlushPendingPush();

  window.addEventListener("storage", onStorage);
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    clearPauseTimer();
    handlers.onUnmount();
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
