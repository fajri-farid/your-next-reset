"use client";

import { useEffect, useState } from "react";

/** Visible boards need no background ticks. The tab title opts into its slower clock. */
export function useLiveClock(intervalMs = 1000, runInBackground = false): Date | null {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    let timer: number | undefined;
    const refresh = () => {
      window.clearInterval(timer);
      if (document.hidden && !runInBackground) return;
      // Read wall time again after suspension instead of counting missed ticks.
      tick();
      timer = window.setInterval(tick, intervalMs);
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [intervalMs, runInBackground]);

  return now;
}
