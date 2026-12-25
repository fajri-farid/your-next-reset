"use client";

import { useEffect, useRef, useState } from "react";
import type { SyncSession } from "@/lib/sync/types";
import { computeSyncedPayloadFingerprint } from "@/lib/sync/reconcile";
import type { AppStateV1 } from "@/features/accounts/types";
import { buildPushSchedule, fingerprintPushSchedule } from "@/features/push/engine/push-schedule";
import { buildPushLabelMirror } from "@/features/push/utils/build-label-mirror";
import { writePushLabelMirror } from "@/lib/push/client/label-mirror";
import { uploadPushSchedule } from "@/lib/push/client/push-api";
import type { PushRoomIdentity } from "@/lib/push/client/room-identity";

/** Coalesces bursts of edits (e.g. several quick taps) into a single upload. */
const UPLOAD_DEBOUNCE_MS = 2000;

/**
 * Keeps the server-side room schedule in sync with local state.
 *
 * Uploads when this device is subscribed, or when it belongs to a Live Sync room (so a
 * window started on a laptop still schedules alerts for the phone). Identical schedules
 * are skipped locally, and the app re-uploads whenever it becomes visible again so
 * `fixed` windows re-arm their next reset.
 */
export function usePushScheduleSync(input: {
  state: AppStateV1;
  hydrated: boolean;
  identity: PushRoomIdentity | null;
  deviceSubscribed: boolean;
  session: SyncSession | null;
  subId?: string;
  onScheduled: () => void;
  onLimited: () => void;
}) {
  const { state, hydrated, identity, deviceSubscribed, session, subId } = input;
  const [visibleTick, setVisibleTick] = useState(0);
  const lastUploadRef = useRef<string | null>(null);
  const [confirmedSub, setConfirmedSub] = useState<string>();
  const onScheduledRef = useRef(input.onScheduled);
  const onLimitedRef = useRef(input.onLimited);

  useEffect(() => {
    onLimitedRef.current = input.onLimited;
    onScheduledRef.current = input.onScheduled;
  }, [input.onLimited, input.onScheduled]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") setVisibleTick((tick) => tick + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, []);

  // A fresh subscription must always receive the current schedule.
  useEffect(() => {
    lastUploadRef.current = null;
  }, [deviceSubscribed, identity, subId]);

  useEffect(() => {
    if (!deviceSubscribed) return;
    void writePushLabelMirror(
      buildPushLabelMirror({
        accounts: state.accounts,
        globalResets: state.globalResets,
        locale: state.preferences.locale,
      }),
    );
  }, [deviceSubscribed, state.accounts, state.globalResets, state.preferences.locale]);

  const hasSession = Boolean(session);
  const sessionCloudMs = session?.lastCloudUpdatedAtMs ?? 0;
  const sessionSyncedFingerprint = session?.lastSyncedFingerprint ?? null;

  useEffect(() => {
    if (!hydrated || !identity || (!deviceSubscribed && !hasSession)) return;
    let disposed = false;
    let pending = true;
    let retries = 0;
    let retryAt = 0;
    let timer: number;

    const upload = () => {
      if (!pending || disposed || Date.now() < retryAt) return;
      pending = false;
      const notices = buildPushSchedule({
        accounts: state.accounts,
        globalResets: state.globalResets,
        sayHiPlans: state.sayHiPlans,
        now: new Date(),
      });
      // Use the shared checkpoint for synced snapshots, even on a slow device clock.
      const synced =
        sessionCloudMs > 0 &&
        sessionSyncedFingerprint === computeSyncedPayloadFingerprint(state);
      const stateUpdatedAtMs = synced
        ? sessionCloudMs
        : Math.max(Date.parse(state.updatedAt) || 0, sessionCloudMs + 1);
      const fingerprint = [identity.roomTag, stateUpdatedAtMs, fingerprintPushSchedule(notices)].join("|");
      if (fingerprint === lastUploadRef.current) return;

      void uploadPushSchedule({ identity, stateUpdatedAtMs, notices }).then((result) => {
        if (disposed) return;
        if (result.ok && result.data.active && !result.data.limited) {
          lastUploadRef.current = fingerprint;
          setConfirmedSub(subId);
          if (deviceSubscribed) onScheduledRef.current();
          return;
        }
        if (result.ok && !result.data.active && !deviceSubscribed) return;
        if (!result.ok && result.reason === "stale") return;
        lastUploadRef.current = null;
        setConfirmedSub(undefined);
        if (deviceSubscribed) onLimitedRef.current();
        if (retries < 2 && !result.ok && (result.reason === "error" || result.reason === "limited")) {
          retries++;
          const delay = result.reason === "limited" ? result.retryMs : 5000 * retries;
          retryAt = Date.now() + delay;
          pending = true;
          window.clearTimeout(timer);
          timer = window.setTimeout(upload, delay);
        }
      });
    };
    // Mobile browsers can freeze timers as soon as the user locks the screen.
    const flushHidden = () => {
      if (document.visibilityState === "hidden") upload();
    };
    timer = window.setTimeout(upload, UPLOAD_DEBOUNCE_MS);
    document.addEventListener("visibilitychange", flushHidden);
    window.addEventListener("pagehide", upload);
    flushHidden();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", flushHidden);
      window.removeEventListener("pagehide", upload);
    };
  }, [
    deviceSubscribed,
    hasSession,
    hydrated,
    identity,
    sessionCloudMs,
    sessionSyncedFingerprint,
    state,
    subId,
    visibleTick,
  ]);

  return !!subId && confirmedSub === subId;
}
