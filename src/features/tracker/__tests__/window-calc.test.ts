import { describe, expect, it } from "vitest";
import type { ShortWindowRule, WeeklyWindowRule } from "@/features/accounts/types";
import {
  computeResetTime,
  computeSafePingWindow,
  deriveShortWindowStatus,
  deriveWeeklyWindowStatus,
} from "../engine/window-calc";

const CLAUDE_RULE: ShortWindowRule = {
  durationMinutes: 300,
  triggerMode: "triggered",
  rounding: "floor-hour",
};

const EXACT_RULE: ShortWindowRule = {
  durationMinutes: 300,
  triggerMode: "triggered",
  rounding: "exact",
};

const CEIL_RULE: ShortWindowRule = {
  durationMinutes: 300,
  triggerMode: "triggered",
  rounding: "ceil-hour",
};

describe("computeResetTime", () => {
  it("computes exact, floor-hour, and ceil-hour reset timestamps", () => {
    const started = new Date(2026, 11, 4, 6, 17, 0);

    const exactEnd = computeResetTime(started, EXACT_RULE);
    expect(exactEnd.getHours()).toBe(11);
    expect(exactEnd.getMinutes()).toBe(17);

    const floorEnd = computeResetTime(started, CLAUDE_RULE);
    expect(floorEnd.getHours()).toBe(11);
    expect(floorEnd.getMinutes()).toBe(0);

    const ceilEnd = computeResetTime(started, CEIL_RULE);
    expect(ceilEnd.getHours()).toBe(12);
    expect(ceilEnd.getMinutes()).toBe(0);
  });

  it("handles midnight crossing cleanly", () => {
    const lateStart = new Date(2026, 11, 4, 22, 30, 0);
    const exactEnd = computeResetTime(lateStart, EXACT_RULE);
    expect(exactEnd.getDate()).toBe(5);
    expect(exactEnd.getHours()).toBe(3);
    expect(exactEnd.getMinutes()).toBe(30);
  });
});

describe("deriveShortWindowStatus (4 honest states + anti auto-loop)", () => {
  it("returns READY when expired in triggered mode (anti auto-loop)", () => {
    const started = new Date(2026, 11, 4, 6, 0, 0);
    const resets = new Date(2026, 11, 4, 11, 0, 0);
    const afterReset = new Date(2026, 11, 4, 11, 5, 0);

    const derived = deriveShortWindowStatus(
      {
        startedAt: started.toISOString(),
        resetsAt: resets.toISOString(),
        hitLimitAt: null,
        plannedStartAt: null,
        todayCompletedSlots: [],
      },
      EXACT_RULE,
      afterReset,
    );

    expect(derived.status).toBe("READY");
    expect(derived.remainingMs).toBe(0);
    expect(derived.resetsAt).toBeNull();
  });

  it("auto-advances only when triggerMode is fixed", () => {
    const fixedRule: ShortWindowRule = {
      durationMinutes: 300,
      triggerMode: "fixed",
      rounding: "exact",
    };
    const resets = new Date(2026, 11, 4, 11, 0, 0);
    const afterReset = new Date(2026, 11, 4, 11, 15, 0);

    const derived = deriveShortWindowStatus(
      {
        startedAt: new Date(2026, 11, 4, 6, 0, 0).toISOString(),
        resetsAt: resets.toISOString(),
        hitLimitAt: null,
        plannedStartAt: null,
        todayCompletedSlots: [],
      },
      fixedRule,
      afterReset,
    );

    expect(derived.status).toBe("ACTIVE");
    expect(derived.resetsAt?.getHours()).toBe(16);
    expect(derived.resetsAt?.getMinutes()).toBe(0);
  });

  it("returns RESET_SOON when <= 30m remain and HIT_LIMIT when marked limited", () => {
    const started = new Date(2026, 11, 4, 6, 0, 0);
    const resets = new Date(2026, 11, 4, 11, 0, 0);
    const soonNow = new Date(2026, 11, 4, 10, 40, 0);

    const soon = deriveShortWindowStatus(
      {
        startedAt: started.toISOString(),
        resetsAt: resets.toISOString(),
        hitLimitAt: null,
        plannedStartAt: null,
        todayCompletedSlots: [],
      },
      EXACT_RULE,
      soonNow,
    );
    expect(soon.status).toBe("RESET_SOON");

    const limited = deriveShortWindowStatus(
      {
        startedAt: started.toISOString(),
        resetsAt: resets.toISOString(),
        hitLimitAt: new Date(2026, 11, 4, 9, 15, 0).toISOString(),
        plannedStartAt: null,
        todayCompletedSlots: [],
      },
      EXACT_RULE,
      soonNow,
    );
    expect(limited.status).toBe("HIT_LIMIT");
  });
});

describe("computeSafePingWindow & weekly status", () => {
  it("computes safe ping window only for floor-hour rounding", () => {
    const anchor = new Date(2026, 11, 4, 6, 12, 0);
    const safe = computeSafePingWindow(anchor, CLAUDE_RULE);
    expect(safe).not.toBeNull();
    expect(safe?.windowStart.getHours()).toBe(6);
    expect(safe?.windowStart.getMinutes()).toBe(0);
    expect(safe?.windowEnd.getMinutes()).toBe(55);
    expect(safe?.resetsAt.getHours()).toBe(11);

    expect(computeSafePingWindow(anchor, EXACT_RULE)).toBeNull();
  });

  it("returns READY when weekly window expires in triggered mode", () => {
    const weeklyRule: WeeklyWindowRule = {
      enabled: true,
      durationDays: 7,
      triggerMode: "triggered",
    };
    const expired = deriveWeeklyWindowStatus(
      {
        startedAt: new Date(2026, 10, 20, 8, 0, 0).toISOString(),
        resetsAt: new Date(2026, 10, 27, 8, 0, 0).toISOString(),
        hitLimitAt: null,
      },
      weeklyRule,
      new Date(2026, 11, 4, 9, 0, 0),
    );
    expect(expired.enabled).toBe(true);
    expect(expired.status).toBe("READY");
  });
});
