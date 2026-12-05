import { describe, expect, it } from "vitest";
import { sanitizeLauncherUrl } from "../url-safety";
import {
  formatCountdown,
  formatDurationShort,
  parseClockHHMM,
} from "../format";

describe("url-safety", () => {
  it("accepts valid https URLs and normalizes them", () => {
    expect(sanitizeLauncherUrl("https://claude.ai")).toBe("https://claude.ai/");
    expect(sanitizeLauncherUrl("  https://chatgpt.com/c/123  ")).toBe(
      "https://chatgpt.com/c/123",
    );
  });

  it("rejects non-https protocols and invalid URLs", () => {
    expect(sanitizeLauncherUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeLauncherUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeLauncherUrl("http://claude.ai")).toBeNull();
    expect(sanitizeLauncherUrl("file:///etc/passwd")).toBeNull();
    expect(sanitizeLauncherUrl("not-a-url")).toBeNull();
    expect(sanitizeLauncherUrl("")).toBeNull();
    expect(sanitizeLauncherUrl(null)).toBeNull();
  });
});

describe("time format helpers", () => {
  it("parses valid HH:MM strings and rejects out-of-range values", () => {
    expect(parseClockHHMM("06:30")).toEqual({ hours: 6, minutes: 30 });
    expect(parseClockHHMM("23:59")).toEqual({ hours: 23, minutes: 59 });
    expect(parseClockHHMM("24:00")).toBeNull();
    expect(parseClockHHMM("12:60")).toBeNull();
    expect(parseClockHHMM("invalid")).toBeNull();
  });

  it("formats countdowns cleanly with zero clamping", () => {
    expect(formatCountdown(0)).toBe("00:00:00");
    expect(formatCountdown(-5000)).toBe("00:00:00");
    expect(formatCountdown((2 * 3600 + 14 * 60 + 5) * 1000)).toBe("02:14:05");
  });

  it("formats short durations in EN and ID", () => {
    expect(formatDurationShort(80, "en")).toBe("1h 20m");
    expect(formatDurationShort(80, "id")).toBe("1j 20m");
    expect(formatDurationShort(45, "en")).toBe("45m");
    expect(formatDurationShort(1500, "en")).toBe("1d 1h");
  });
});
