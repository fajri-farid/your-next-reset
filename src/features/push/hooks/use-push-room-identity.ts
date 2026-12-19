"use client";

import {
  derivePushRoomIdentity,
  getOrCreateLocalPushSecret,
  type PushRoomIdentity,
} from "@/lib/push/client/room-identity";
import { loadSyncSession } from "@/lib/sync/session-storage";
import { useEffect, useState } from "react";

/**
 * Resolves the push room identity for this device: derived from the Live Sync
 * `secretKey` when paired (shared by every device in the room), otherwise from a
 * per-browser local secret. Returns `null` until hashing finishes.
 *
 * The persisted sync session is read directly because the in-memory Live Sync session
 * appears a frame after hydration; using only that value would briefly resolve the
 * local room and re-register the device into the wrong room on every app open.
 */
export function usePushRoomIdentity(
  syncSecretKey: string | null,
  enabled: boolean,
): PushRoomIdentity | null {
  const [identity, setIdentity] = useState<PushRoomIdentity | null>(null);

  useEffect(() => {
    if (!enabled || typeof globalThis.crypto?.subtle === "undefined") return;
    let cancelled = false;
    const secret =
      syncSecretKey ??
      loadSyncSession()?.secretKey ??
      getOrCreateLocalPushSecret();
    void derivePushRoomIdentity(secret).then((next) => {
      if (!cancelled) setIdentity(next);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, syncSecretKey]);

  return enabled ? identity : null;
}
