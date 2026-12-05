import { describe, expect, it } from "vitest";
import { parsePlatformResetText } from "../engine/smart-paste";

describe("parsePlatformResetText (local regex smart paste)", () => {
  const now = new Date(2026, 11, 4, 10, 0, 0); // Friday, Dec 4, 2026 10:00

  it("parses English and Indonesian relative durations", () => {
    const en = parsePlatformResetText(
      "You've reached your limit. Your limit will reset in 2 hr 14 min.",
      now,
    );
    expect(en).not.toBeNull();
    expect(en?.targetScope).toBe("short");
    expect(en?.suggestHitLimit).toBe(true);
    expect(en?.resetsAt.getHours()).toBe(12);
    expect(en?.resetsAt.getMinutes()).toBe(14);

    const id = parsePlatformResetText("Reset dalam 1j 30m", now);
    expect(id?.targetScope).toBe("short");
    expect(id?.resetsAt.getHours()).toBe(11);
    expect(id?.resetsAt.getMinutes()).toBe(30);

    const weekly = parsePlatformResetText("Weekly limit resets in 3d 4h", now);
    expect(weekly?.targetScope).toBe("weekly");
    expect(weekly?.resetsAt.getDate()).toBe(7);
    expect(weekly?.resetsAt.getHours()).toBe(14);
  });

  it("parses 12-hour and 24-hour clock times and rolls past times to tomorrow", () => {
    const pm = parsePlatformResetText("Limit resets at 4:00 PM", now);
    expect(pm?.resetsAt.getDate()).toBe(4);
    expect(pm?.resetsAt.getHours()).toBe(16);
    expect(pm?.resetsAt.getMinutes()).toBe(0);

    const pastToday = parsePlatformResetText("Resets at 08:30", now);
    expect(pastToday?.resetsAt.getDate()).toBe(5);
    expect(pastToday?.resetsAt.getHours()).toBe(8);
    expect(pastToday?.resetsAt.getMinutes()).toBe(30);
  });

  it("parses weekday + clock time as weekly scope", () => {
    const thu = parsePlatformResetText("Resets Thu 10:00 AM", now);
    expect(thu).not.toBeNull();
    expect(thu?.targetScope).toBe("weekly");
    expect(thu?.resetsAt.getDay()).toBe(4); // Thursday
    expect(thu?.resetsAt.getHours()).toBe(10);
  });

  it("safely returns null on invalid, empty, or oversized inputs", () => {
    expect(parsePlatformResetText("", now)).toBeNull();
    expect(parsePlatformResetText("Hello world, no reset here", now)).toBeNull();
    expect(parsePlatformResetText("a".repeat(600), now)).toBeNull();
  });
});
