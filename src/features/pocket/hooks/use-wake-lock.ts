"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type WakeLockToggleOutcome =
  | "enabled"
  | "disabled"
  | "unsupported"
  | "failed";

/**
 * Manages the Screen Wake Lock API so Pocket mode can stay visible as a desk
 * clock without letting the device sleep. Automatically re-acquires the lock
 * when the tab returns to the foreground and releases cleanly on unmount.
 */
export function useWakeLock() {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);

  const desiredRef = useRef(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  const releaseSentinel = useCallback(async () => {
    const current = sentinelRef.current;
    sentinelRef.current = null;
    if (!current) return;

    try {
      await current.release();
    } catch {
      // Ignore release errors when the browser has already dropped the lock.
    }
  }, []);

  const acquireSentinel = useCallback(async (): Promise<boolean> => {
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return false;
    }

    try {
      const sentinel = await navigator.wakeLock.request("screen");
      // Guard against the user toggling off while the request was in flight.
      if (!desiredRef.current) {
        await sentinel.release().catch(() => undefined);
        return false;
      }

      sentinelRef.current = sentinel;
      setActive(true);

      const handleRelease = () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
        }
        // Only reflect inactive when not immediately re-acquiring on visibility.
        if (!desiredRef.current || document.visibilityState !== "visible") {
          setActive(false);
        }
      };

      sentinel.addEventListener("release", handleRelease, { once: true });
      return true;
    } catch {
      setActive(false);
      return false;
    }
  }, []);

  useEffect(() => {
    const isSupported =
      typeof navigator !== "undefined" && "wakeLock" in navigator;
    const frame = requestAnimationFrame(() => {
      setSupported(isSupported);
    });

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        desiredRef.current &&
        !sentinelRef.current
      ) {
        void acquireSentinel();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      desiredRef.current = false;
      void releaseSentinel();
    };
  }, [acquireSentinel, releaseSentinel]);

  const toggle = useCallback(async (): Promise<WakeLockToggleOutcome> => {
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return "unsupported";
    }

    if (desiredRef.current) {
      desiredRef.current = false;
      setActive(false);
      await releaseSentinel();
      return "disabled";
    }

    desiredRef.current = true;
    const ok = await acquireSentinel();
    if (!ok) {
      desiredRef.current = false;
      return "failed";
    }
    return "enabled";
  }, [acquireSentinel, releaseSentinel]);

  return {
    supported,
    active,
    toggle,
  };
}
