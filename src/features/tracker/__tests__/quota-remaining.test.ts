import { describe, expect, it } from "vitest";
import {
  clampRemainingPct,
  deriveEffectiveQuota,
  formatQuotaAge,
  getQuotaTone,
  pickTightestQuotaTone,
} from "../engine/quota-remaining";
import {
  deriveShortWindowStatus,
  deriveWeeklyWindowStatus,
} from "../engine/window-calc";
import type {
  ShortWindowRule,
  WeeklyWindowRule,
} from "@/features/accounts/types";

const SHORT_TRIGGERED: ShortWindowRule = {
  durationMinutes: 300,
  triggerMode: "triggered",
  rounding: "exact",
};

const SHORT_FIXED: ShortWindowRule = {
  durationMinutes: 300,
  triggerMode: "fixed",
  rounding: "exact",
};

const WEEKLY_RULE: WeeklyWindowRule = {
  enabled: true,
  durationDays: 7,
  triggerMode: "triggered",
};

describe("quota-remaining domain engine", () => {
  it("clamps percentages and classifies semantic tone bands for % left", () => {
    expect(clampRemainingPct(120)).toBe(100);
    expect(clampRemainingPct(-5)).toBe(0);
    expect(clampRemainingPct(36.6)).toBe(37);
    expect(clampRemainingPct(Number.NaN)).toBe(0);

    expect(getQuotaTone(100)).toBe("healthy");
    expect(getQuotaTone(36)).toBe("healthy");
    expect(getQuotaTone(35)).toBe("low");
    expect(getQuotaTone(16)).toBe("low");
    expect(getQuotaTone(15)).toBe("critical");
    expect(getQuotaTone(0)).toBe("critical");
  });

  it("derives active remaining quota, staleness, and auto-clears after triggered reset", () => {
    const start = new Date("2026-12-12T08:00:00Z");
    const reset = new Date("2026-12-12T13:00:00Z");
    const runtime = {
      startedAt: start.toISOString(),
      resetsAt: reset.toISOString(),
      hitLimitAt: null,
      plannedStartAt: null,
      todayCompletedSlots: [],
      quota: {
        remainingPct: 25,
        updatedAt: "2026-12-12T09:00:00Z",
      },
    };

    const freshNow = new Date("2026-12-12T09:20:00Z");
    const freshDerived = deriveShortWindowStatus(runtime, SHORT_TRIGGERED, freshNow);
    const freshQuota = deriveEffectiveQuota({
      scope: "short",
      runtime,
      derived: freshDerived,
      now: freshNow,
    });
    expect(freshQuota?.remainingPct).toBe(25);
    expect(freshQuota?.tone).toBe("low");
    expect(freshQuota?.ageMinutes).toBe(20);
    expect(freshQuota?.isStale).toBe(false);

    const staleNow = new Date("2026-12-12T10:30:00Z");
    const staleDerived = deriveShortWindowStatus(runtime, SHORT_TRIGGERED, staleNow);
    const staleQuota = deriveEffectiveQuota({
      scope: "short",
      runtime,
      derived: staleDerived,
      now: staleNow,
    });
    expect(staleQuota?.ageMinutes).toBe(90);
    expect(staleQuota?.isStale).toBe(true);

    // Once the 5h window resets (now >= resetsAt -> READY), stale % from the old cycle auto-clears.
    const afterReset = new Date("2026-12-12T13:01:00Z");
    const afterDerived = deriveShortWindowStatus(runtime, SHORT_TRIGGERED, afterReset);
    expect(afterDerived.status).toBe("READY");
    expect(
      deriveEffectiveQuota({
        scope: "short",
        runtime,
        derived: afterDerived,
        now: afterReset,
      }),
    ).toBeNull();
  });

  it("auto-clears fixed-schedule quota when a new cycle starts and infers 0% on HIT_LIMIT", () => {
    const runtime = {
      startedAt: "2026-12-12T08:00:00Z",
      resetsAt: "2026-12-12T13:00:00Z",
      hitLimitAt: null,
      plannedStartAt: null,
      todayCompletedSlots: [],
      quota: { remainingPct: 40, updatedAt: "2026-12-12T10:00:00Z" },
    };

    const nextCycleNow = new Date("2026-12-12T13:15:00Z");
    const fixedDerived = deriveShortWindowStatus(runtime, SHORT_FIXED, nextCycleNow);
    expect(fixedDerived.status).toBe("ACTIVE");
    expect(
      deriveEffectiveQuota({
        scope: "short",
        runtime,
        derived: fixedDerived,
        now: nextCycleNow,
      }),
    ).toBeNull();

    const hitRuntime = {
      startedAt: "2026-12-12T08:00:00Z",
      resetsAt: "2026-12-12T13:00:00Z",
      hitLimitAt: "2026-12-12T10:00:00Z",
      plannedStartAt: null,
      todayCompletedSlots: [],
    };
    const hitNow = new Date("2026-12-12T10:15:00Z");
    const hitDerived = deriveShortWindowStatus(hitRuntime, SHORT_TRIGGERED, hitNow);
    const hitQuota = deriveEffectiveQuota({
      scope: "short",
      runtime: hitRuntime,
      derived: hitDerived,
      now: hitNow,
    });
    expect(hitQuota?.remainingPct).toBe(0);
    expect(hitQuota?.tone).toBe("critical");
    expect(hitQuota?.inferredFromHitLimit).toBe(true);
  });

  it("preserves standalone weekly % left even when weekly resetsAt is not set yet", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    const weeklyRuntime = {
      startedAt: null,
      resetsAt: null,
      hitLimitAt: null,
      quota: { remainingPct: 30, updatedAt: "2026-12-12T09:30:00Z" },
    };
    const derived = deriveWeeklyWindowStatus(weeklyRuntime, WEEKLY_RULE, now);
    const quota = deriveEffectiveQuota({
      scope: "weekly",
      runtime: weeklyRuntime,
      derived,
      now,
    });
    expect(quota?.remainingPct).toBe(30);
    expect(quota?.tone).toBe("low");
    expect(quota?.isStale).toBe(false);
  });

  it("formats compact bilingual snapshot ages and selects tightest tone", () => {
    expect(formatQuotaAge(0, "en")).toBe("just now");
    expect(formatQuotaAge(0, "id")).toBe("baru saja");
    expect(formatQuotaAge(15, "en")).toBe("15m ago");
    expect(formatQuotaAge(15, "id")).toBe("15m lalu");
    expect(formatQuotaAge(120, "en")).toBe("2h ago");
    expect(formatQuotaAge(120, "id")).toBe("2j lalu");
    expect(formatQuotaAge(2880, "en")).toBe("2d ago");
    expect(formatQuotaAge(2880, "id")).toBe("2hr lalu");

    const healthy = {
      remainingPct: 80,
      updatedAt: new Date(),
      ageMinutes: 1,
      isStale: false,
      tone: "healthy" as const,
      inferredFromHitLimit: false,
    };
    const critical = {
      ...healthy,
      remainingPct: 10,
      tone: "critical" as const,
    };
    expect(pickTightestQuotaTone(healthy, critical)).toBe("critical");
    expect(pickTightestQuotaTone(null, healthy)).toBe("healthy");
    expect(pickTightestQuotaTone(null, null)).toBeNull();
  });
});
