import { describe, expect, it, vi } from "vitest";
import {
  formatClockHHMM,
  formatCountdown,
  formatDurationShort,
  formatSyncTimestamp,
  formatWeekdayClock,
  isoToDateTimeLocalValue,
  parseClockHHMM,
  toDateTimeLocalValue,
} from "../format";

describe("time format utilities", () => {
  it("parses valid 24-hour HH:MM strings and rejects invalid inputs", () => {
    expect(parseClockHHMM("07:30")).toEqual({ hours: 7, minutes: 30 });
    expect(parseClockHHMM("23:59")).toEqual({ hours: 23, minutes: 59 });
    expect(parseClockHHMM("24:00")).toBeNull();
    expect(parseClockHHMM("12:60")).toBeNull();
    expect(parseClockHHMM("abc")).toBeNull();
  });

  it("caches Intl.DateTimeFormat instances across repeated clock and weekday calls", () => {
    const sample = new Date("2026-12-19T08:45:00.000Z");
    // Warm caches for UTC and both locales.
    expect(formatClockHHMM(sample, "UTC")).toBe("08:45");
    expect(formatWeekdayClock(sample, "en").length).toBeGreaterThan(4);
    expect(formatWeekdayClock(sample, "id").length).toBeGreaterThan(4);

    const spy = vi.spyOn(Intl, "DateTimeFormat");
    expect(formatClockHHMM(new Date("2026-12-19T09:15:00.000Z"), "UTC")).toBe("09:15");
    expect(formatWeekdayClock(new Date("2026-12-20T09:15:00.000Z"), "en").length).toBeGreaterThan(4);
    expect(formatWeekdayClock(new Date("2026-12-20T09:15:00.000Z"), "id").length).toBeGreaterThan(4);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("formats countdowns, short durations, sync timestamps, and datetime-local values", () => {
    expect(formatCountdown(3_661_000)).toBe("01:01:01");
    expect(formatCountdown(-5000)).toBe("00:00:00");
    expect(formatDurationShort(1505, "en")).toBe("1d 1h 5m");
    expect(formatDurationShort(1505, "id")).toBe("1hr 1j 5m");

    const local = new Date(2026, 11, 19, 14, 5, 0);
    const sameDay = new Date(2026, 11, 19, 16, 0, 0);
    const nextDay = new Date(2026, 11, 20, 16, 0, 0);
    expect(formatSyncTimestamp(local, sameDay, "en")).toBe("14:05");
    expect(formatSyncTimestamp(local, nextDay, "en")).toContain("14:05");

    expect(toDateTimeLocalValue(local)).toBe("2026-12-19T14:05");
    expect(isoToDateTimeLocalValue(local.toISOString())).toBe("2026-12-19T14:05");
    expect(isoToDateTimeLocalValue(null)).toBe("");
    expect(isoToDateTimeLocalValue("invalid-date")).toBe("");
  });
});
