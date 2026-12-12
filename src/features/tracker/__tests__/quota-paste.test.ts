import { describe, expect, it } from "vitest";
import {
  extractRemainingPercent,
  parseSmartQuotaPaste,
} from "../engine/quota-paste";

describe("quota-paste local parser (EN & ID)", () => {
  const now = new Date(2026, 11, 4, 10, 0, 0); // Friday, Dec 4, 2026 10:00

  it("extracts explicit remaining % and auto-converts used % into remaining %", () => {
    expect(extractRemainingPercent("20% left")).toEqual({
      remainingPct: 20,
      convertedFromUsedPct: null,
    });
    expect(extractRemainingPercent("Sisa 35%")).toEqual({
      remainingPct: 35,
      convertedFromUsedPct: null,
    });
    expect(extractRemainingPercent("Current session 64% used")).toEqual({
      remainingPct: 36,
      convertedFromUsedPct: 64,
    });
    expect(extractRemainingPercent("78% terpakai")).toEqual({
      remainingPct: 22,
      convertedFromUsedPct: 78,
    });
    expect(extractRemainingPercent("45%")).toEqual({
      remainingPct: 45,
      convertedFromUsedPct: null,
    });
  });

  it("parses combined reset time and percentage on a single line", () => {
    const claudeShort = parseSmartQuotaPaste(
      "Current session 64% used · Resets in 2 hr 14 min",
      now,
    );
    expect(claudeShort?.short?.remainingPct).toBe(36);
    expect(claudeShort?.short?.convertedFromUsedPct).toBe(64);
    expect(claudeShort?.short?.resetsAt?.getHours()).toBe(12);
    expect(claudeShort?.short?.resetsAt?.getMinutes()).toBe(14);
    expect(claudeShort?.weekly).toBeNull();

    const weeklyId = parseSmartQuotaPaste(
      "Mingguan sisa 25% · Resets Thu 10:00 AM",
      now,
    );
    expect(weeklyId?.weekly?.remainingPct).toBe(25);
    expect(weeklyId?.weekly?.resetsAt?.getDay()).toBe(4);
    expect(weeklyId?.short).toBeNull();
  });

  it("parses multi-line usage blocks and inline dual-window snippets for 5h + 7d", () => {
    const multiLine = parseSmartQuotaPaste(
      [
        "Current session",
        "Resets in 2 hr 14 min",
        "64% used",
        "Weekly limits",
        "Resets Thu 10:00 AM",
        "78% used",
      ].join("\n"),
      now,
    );
    expect(multiLine?.short?.remainingPct).toBe(36);
    expect(multiLine?.short?.convertedFromUsedPct).toBe(64);
    expect(multiLine?.short?.resetsAt?.getHours()).toBe(12);
    expect(multiLine?.weekly?.remainingPct).toBe(22);
    expect(multiLine?.weekly?.convertedFromUsedPct).toBe(78);
    expect(multiLine?.weekly?.resetsAt?.getDay()).toBe(4);

    const inlineDual = parseSmartQuotaPaste("5h 40% left | 7d 25% left", now);
    expect(inlineDual?.short?.remainingPct).toBe(40);
    expect(inlineDual?.short?.resetsAt).toBeNull();
    expect(inlineDual?.weekly?.remainingPct).toBe(25);
    expect(inlineDual?.weekly?.resetsAt).toBeNull();

    const labeledWithReset = parseSmartQuotaPaste(
      "5h: 40% left, resets in 2h 10m",
      now,
    );
    expect(labeledWithReset?.short?.remainingPct).toBe(40);
    expect(labeledWithReset?.short?.resetsAt?.getHours()).toBe(12);
    expect(labeledWithReset?.short?.resetsAt?.getMinutes()).toBe(10);

    // Middot-separated inline dual paste and Claude sub-model row protection ("All models" beats later "Sonnet only")
    const middotDual = parseSmartQuotaPaste("5h 40% · 7d 25%", now);
    expect(middotDual?.short?.remainingPct).toBe(40);
    expect(middotDual?.weekly?.remainingPct).toBe(25);

    const claudeWithSubModel = parseSmartQuotaPaste(
      [
        "Current session",
        "Resets in 2 hr 14 min",
        "64% used",
        "Weekly limits",
        "All models",
        "Resets Thu 10:00 AM",
        "78% used",
        "Sonnet only",
        "25% used",
      ].join("\n"),
      now,
    );
    expect(claudeWithSubModel?.weekly?.remainingPct).toBe(22);
    expect(claudeWithSubModel?.weekly?.convertedFromUsedPct).toBe(78);
  });

  it("respects fallbackScope for bare percentage inputs and suggests Hit Limit at 0% left", () => {
    const weeklyOnly = parseSmartQuotaPaste("30% left", now, "weekly");
    expect(weeklyOnly?.weekly?.remainingPct).toBe(30);
    expect(weeklyOnly?.short).toBeNull();

    const exhausted = parseSmartQuotaPaste("100% used · Resets in 1h", now);
    expect(exhausted?.short?.remainingPct).toBe(0);
    expect(exhausted?.short?.suggestHitLimit).toBe(true);
  });

  it("returns null on empty, unmatched, or oversized inputs", () => {
    expect(parseSmartQuotaPaste("", now)).toBeNull();
    expect(parseSmartQuotaPaste("Just chatting normally", now)).toBeNull();
    expect(parseSmartQuotaPaste("a".repeat(600), now)).toBeNull();
  });
});
