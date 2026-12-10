import { describe, expect, it } from "vitest";
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildIcsFilename,
  formatCalendarUtcTimestamp,
} from "@/features/tracker/engine/calendar-reminder";

describe("calendar-reminder engine", () => {
  const startAt = new Date("2026-12-06T06:00:00.000Z");
  const now = new Date("2026-12-06T01:00:00.000Z");

  it("formats UTC timestamps and builds valid Google Calendar URLs", () => {
    expect(formatCalendarUtcTimestamp(startAt)).toBe("20261206T060000Z");

    const url = buildGoogleCalendarUrl({
      title: "Claude Work resets",
      description: "Quota ready to use again.",
      startAt,
      durationMinutes: 15,
    });

    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://calendar.google.com");
    expect(parsed.pathname).toBe("/calendar/render");
    expect(parsed.searchParams.get("action")).toBe("TEMPLATE");
    expect(parsed.searchParams.get("text")).toBe("Claude Work resets");
    expect(parsed.searchParams.get("dates")).toBe(
      "20261206T060000Z/20261206T061500Z",
    );
    expect(parsed.searchParams.get("details")).toBe("Quota ready to use again.");
  });

  it("generates RFC 5545 .ics content with escaped characters and VALARM", () => {
    const ics = buildIcsContent(
      {
        title: "Claude; Work, Reset\nNow",
        description: "Back\\ready; soon",
        startAt,
        durationMinutes: 20,
        uidSeed: "claude-work",
      },
      now,
    );

    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("UID:claude-work-20261206T060000Z@yournextreset.local\r\n");
    expect(ics).toContain("DTSTART:20261206T060000Z\r\n");
    expect(ics).toContain("DTEND:20261206T062000Z\r\n");
    expect(ics).toContain("SUMMARY:Claude\\; Work\\, Reset\\nNow\r\n");
    expect(ics).toContain("DESCRIPTION:Back\\\\ready\\; soon\r\n");
    expect(ics).toContain("BEGIN:VALARM\r\nTRIGGER:-PT10M\r\n");
    expect(ics).toContain("BEGIN:VALARM\r\nTRIGGER:-PT1M\r\n");
    expect(ics).toContain("BEGIN:VALARM\r\nTRIGGER:PT0M\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("produces safe lowercase .ics filenames", () => {
    expect(buildIcsFilename("Claude #2 (Work)")).toBe(
      "yournextreset-claude-2-work.ics",
    );
    expect(buildIcsFilename("   ")).toBe("yournextreset-reminder.ics");
  });
});
