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

  it("parses tomorrow/besok and explicit month-day calendar dates (EN & ID)", () => {
    const besok = parsePlatformResetText("Besok jam 07.00", now);
    expect(besok?.resetsAt.getDate()).toBe(5);
    expect(besok?.resetsAt.getHours()).toBe(7);
    expect(besok?.resetsAt.getMinutes()).toBe(0);

    const tomorrow = parsePlatformResetText("Global reset Tomorrow 7:30 AM", now);
    expect(tomorrow?.resetsAt.getDate()).toBe(5);
    expect(tomorrow?.resetsAt.getHours()).toBe(7);
    expect(tomorrow?.resetsAt.getMinutes()).toBe(30);

    const idCal = parsePlatformResetText("Reset global 15 Des 14.30", now);
    expect(idCal?.resetsAt.getMonth()).toBe(11);
    expect(idCal?.resetsAt.getDate()).toBe(15);
    expect(idCal?.resetsAt.getHours()).toBe(14);
    expect(idCal?.resetsAt.getMinutes()).toBe(30);

    const enCal = parsePlatformResetText("Resets Dec 15, 7:00 AM", now);
    expect(enCal?.resetsAt.getMonth()).toBe(11);
    expect(enCal?.resetsAt.getDate()).toBe(15);
    expect(enCal?.resetsAt.getHours()).toBe(7);
  });

  it("parses decimal durations accurately without misreading digits after the dot", () => {
    const decimalEn = parsePlatformResetText("Resets in 1.5h", now);
    expect(decimalEn).not.toBeNull();
    expect(decimalEn!.targetScope).toBe("short");
    expect(decimalEn!.resetsAt.getTime() - now.getTime()).toBe(90 * 60_000);

    const decimalId = parsePlatformResetText("Reset dalam 1,5 jam", now);
    expect(decimalId).not.toBeNull();
    expect(decimalId!.resetsAt.getTime() - now.getTime()).toBe(90 * 60_000);

    const decimalDays = parsePlatformResetText("Weekly limit resets in 2.5d", now);
    expect(decimalDays).not.toBeNull();
    expect(decimalDays!.targetScope).toBe("weekly");
    expect(decimalDays!.resetsAt.getTime() - now.getTime()).toBe(60 * 60 * 60_000);
  });

  it("converts explicit timezone suffixes (UTC, PST, WIB, UTC+7) into exact instants", () => {
    const utcNow = new Date("2026-12-04T10:00:00.000Z"); // Friday 10:00 UTC

    const utcClock = parsePlatformResetText("Resets at 4:00 PM UTC", utcNow);
    expect(utcClock?.resetsAt.toISOString()).toBe("2026-12-04T16:00:00.000Z");

    // 10:00 PST (UTC-8) = 18:00 UTC same day
    const pstClock = parsePlatformResetText("Resets at 10:00 AM PST", utcNow);
    expect(pstClock?.resetsAt.toISOString()).toBe("2026-12-04T18:00:00.000Z");

    // Dec 15 07:00 UTC+7 = Dec 15 00:00 UTC
    const calOffset = parsePlatformResetText("Global reset Dec 15 07:00 UTC+7", utcNow);
    expect(calOffset?.targetScope).toBe("weekly");
    expect(calOffset?.resetsAt.toISOString()).toBe("2026-12-15T00:00:00.000Z");

    // Besok 07:00 WIB (UTC+7): at 10:00 UTC (= 17:00 WIB Dec 4), tomorrow WIB is Dec 5 07:00 WIB = Dec 5 00:00 UTC
    const wibTomorrow = parsePlatformResetText("Besok 07:00 WIB", utcNow);
    expect(wibTomorrow?.resetsAt.toISOString()).toBe("2026-12-05T00:00:00.000Z");

    // Thu 10:00 AM UTC from Fri Dec 4 = Thu Dec 10 10:00 UTC
    const thuUtc = parsePlatformResetText("Resets Thu 10:00 AM UTC", utcNow);
    expect(thuUtc?.targetScope).toBe("weekly");
    expect(thuUtc?.resetsAt.toISOString()).toBe("2026-12-10T10:00:00.000Z");
  });

  it("safely returns null on invalid, empty, or oversized inputs", () => {
    expect(parsePlatformResetText("", now)).toBeNull();
    expect(parsePlatformResetText("Hello world, no reset here", now)).toBeNull();
    expect(parsePlatformResetText("a".repeat(600), now)).toBeNull();
  });
});
