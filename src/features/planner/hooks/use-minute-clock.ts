"use client";

import { useCallback, useEffect, useState } from "react";
import { msUntilNextMinute } from "@/features/planner/utils/planner-clock";

/**
 * Minute-aligned wall clock for planner views that never need 1-second updates.
 *
 * - Runs zero timers while `active` is false or while the document is hidden.
 * - Re-syncs immediately when the tab becomes visible, when `syncKey` changes
 *   (e.g. an account timer was edited), or when `refreshNow` is called explicitly.
 */
export function useMinuteClock(
  active: boolean,
  fallbackIso: string,
  syncKey?: string,
): {
  now: Date;
  refreshNow: () => Date;
} {
  const [clockNow, setClockNow] = useState<Date | null>(null);

  const refreshNow = useCallback(() => {
    const fresh = new Date();
    setClockNow(fresh);
    return fresh;
  }, []);

  useEffect(() => {
    if (!active) return;

    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const fresh = new Date();
      setClockNow(fresh);
      timer = window.setTimeout(schedule, msUntilNextMinute(fresh.getTime()));
    };

    // Defer initial tick into a macrotask to stay hydration-safe and avoid sync setState in effect.
    timer = window.setTimeout(schedule, 0);
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("pageshow", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("pageshow", schedule);
    };
  }, [active, syncKey]);

  const now = clockNow ?? new Date(fallbackIso);
  return { now, refreshNow };
}
