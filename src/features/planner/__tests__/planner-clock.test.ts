import { describe, expect, it } from "vitest";
import {
  formatPlanClock,
  formatPlanDateTime,
  msUntilNextMinute,
} from "../utils/planner-clock";

describe("msUntilNextMinute", () => {
  it("aligns to the next wall-clock minute boundary with cushion", () => {
    const exactMinute = Date.UTC(2026, 11, 25, 10, 0, 0, 0);
    expect(msUntilNextMinute(exactMinute)).toBe(60_050);

    const midMinute = Date.UTC(2026, 11, 25, 10, 0, 35, 200);
    expect(msUntilNextMinute(midMinute)).toBe(24_850);

    const justBeforeBoundary = Date.UTC(2026, 11, 25, 10, 0, 59, 990);
    expect(msUntilNextMinute(justBeforeBoundary)).toBe(60);

    // Firing right at the cushion offset waits a full 60s instead of double-ticking.
    const atCushion = Date.UTC(2026, 11, 25, 10, 1, 0, 50);
    expect(msUntilNextMinute(atCushion)).toBe(60_000);
  });

  it("handles custom zero cushion and invalid timestamps safely", () => {
    const halfMinute = Date.UTC(2026, 11, 25, 10, 0, 30, 0);
    expect(msUntilNextMinute(halfMinute, 0)).toBe(30_000);
    expect(msUntilNextMinute(Number.NaN)).toBe(60_000);
    expect(msUntilNextMinute(-1)).toBe(60_000);
  });
});

describe("planner cached date/time formatters", () => {
  it("formats same-day times without date prefix and preserves non-zero seconds", () => {
    const now = new Date(2026, 11, 25, 14, 0, 0);
    const sameDay = new Date(2026, 11, 25, 18, 30, 0);
    const withSeconds = new Date(2026, 11, 25, 18, 30, 9);

    expect(formatPlanClock(sameDay, now, "en")).toBe("18:30");
    expect(formatPlanClock(sameDay, now, "id")).toBe("18:30");
    expect(formatPlanClock(withSeconds, now, "en")).toBe("18:30:09");
  });

  it("prefixes short localized date for another day and includes year across years", () => {
    const now = new Date(2026, 11, 25, 22, 0, 0);
    const nextDay = new Date(2026, 11, 26, 7, 15, 0);
    const nextYear = new Date(2027, 0, 2, 9, 0, 0);

    const nextDayEn = formatPlanClock(nextDay, now, "en");
    expect(nextDayEn).toContain("· 07:15");
    expect(nextDayEn).not.toContain("2026");

    const nextYearEn = formatPlanClock(nextYear, now, "en");
    expect(nextYearEn).toContain("2027");
    expect(nextYearEn).toContain("· 09:00");

    const nextYearId = formatPlanClock(nextYear, now, "id");
    expect(nextYearId).toContain("2027");
    expect(nextYearId).toContain("· 09:00");
  });

  it("formats saved plan work-start timestamps consistently in EN and ID", () => {
    const workAt = new Date(2026, 11, 25, 22, 0, 0);
    const enFirst = formatPlanDateTime(workAt, "en");
    const enSecond = formatPlanDateTime(workAt, "en");
    const idFirst = formatPlanDateTime(workAt, "id");

    expect(enFirst).toBe(enSecond);
    expect(enFirst).toContain("22:00");
    expect(idFirst).toMatch(/22[.:]00/);
  });
});
