import {
  parsePlatformResetText,
  type ParsedResetScope,
} from "@/features/tracker/engine/smart-paste";
import { clampRemainingPct } from "@/features/tracker/engine/quota-remaining";

export interface ParsedWindowQuotaPatch {
  resetsAt: Date | null;
  remainingPct: number | null;
  /** Original `% used` value when NextReset auto-converted `X% used` into `(100 - X)% left`. */
  convertedFromUsedPct: number | null;
  suggestHitLimit: boolean;
}

export interface ParsedSmartQuotaPaste {
  short: ParsedWindowQuotaPatch | null;
  weekly: ParsedWindowQuotaPatch | null;
}

const MAX_PASTE_LENGTH = 500;

const HIT_LIMIT_HINT_REGEX =
  /\b(?:reached\s+your\s+limit|limit\s+reached|hit\s+limit|usage\s+limit|rate\s+limit|cooldown|kena\s+limit|batas\s+tercapai)\b/i;

const SHORT_SCOPE_HINT_REGEX =
  /\b(?:current\s+session|session\s+limit|short\s+window|5\s*-?\s*h(?:our|ours|r|rs)?|3\s*-?\s*h(?:our|ours|r|rs)?|5\s*j(?:am)?|3\s*j(?:am)?|sesi(?:\s+saat\s+ini)?)\b/i;

const WEEKLY_SCOPE_HINT_REGEX =
  /\b(?:weekly(?:\s+limits?)?|all\s+models|7\s*-?\s*d(?:ay|ays)?|7\s*-?\s*h(?:ari)?|mingguan)\b/i;

const LEADING_SCOPE_PREFIX_REGEX =
  /^(?:(?:5|3)\s*-?\s*(?:h(?:our|ours|r|rs)?|j(?:am)?)|7\s*-?\s*(?:d(?:ay|ays)?|h(?:ari)?))(?:\s*(?:window|limit|quota|jendela|kuota))?\s*(?:[:\-–—]\s*|\s+)(?=\S)/i;

interface ExtractedPercent {
  remainingPct: number;
  convertedFromUsedPct: number | null;
}

/**
 * Extracts a quota percentage from an AI usage snippet (EN & ID).
 *
 * Precedence:
 * 1. Explicit remaining phrasing (`20% left`, `35% remaining`, `sisa 25%`, `25% tersisa`)
 * 2. Explicit used phrasing (`64% used`, `78% terpakai`, `used: 80%`) -> auto-converts to `100 - X` left
 * 3. Bare percentage (`40%`) -> treated directly as `% left`
 */
export function extractRemainingPercent(text: string): ExtractedPercent | null {
  if (!text || text.length > MAX_PASTE_LENGTH) return null;

  // 1a. Suffix remaining: "20% left", "35% quota remaining", "25% tersisa"
  const suffixLeft = text.match(
    /\b(\d{1,3}(?:[.,]\d+)?)\s*%\s*(?:(?:of\s+)?(?:quota|limit|kuota)\s+)?(?:left|remaining|avail(?:able)?|tersisa|sisa)\b/i,
  );
  if (suffixLeft) {
    const raw = Number(suffixLeft[1].replace(",", "."));
    if (raw >= 0 && raw <= 100) {
      return { remainingPct: clampRemainingPct(raw), convertedFromUsedPct: null };
    }
  }

  // 1b. Prefix remaining: "sisa 25%", "remaining: 60%", "left 45%"
  const prefixLeft = text.match(
    /\b(?:left|remaining|tersisa|sisa)(?:\s+kuota|\s+quota)?\s*[:=]?\s*(\d{1,3}(?:[.,]\d+)?)\s*%/i,
  );
  if (prefixLeft) {
    const raw = Number(prefixLeft[1].replace(",", "."));
    if (raw >= 0 && raw <= 100) {
      return { remainingPct: clampRemainingPct(raw), convertedFromUsedPct: null };
    }
  }

  // 2a. Suffix used: "64% used", "78% of limit used", "75% terpakai", "80% dipakai"
  const suffixUsed = text.match(
    /\b(\d{1,3}(?:[.,]\d+)?)\s*%\s*(?:(?:of\s+)?(?:quota|limit|kuota)\s+)?(?:used|consumed|spent|terpakai|dipakai|tergunakan)\b/i,
  );
  if (suffixUsed) {
    const raw = Number(suffixUsed[1].replace(",", "."));
    if (raw >= 0 && raw <= 100) {
      return {
        remainingPct: clampRemainingPct(100 - raw),
        convertedFromUsedPct: raw,
      };
    }
  }

  // 2b. Prefix used: "used: 64%", "terpakai 75%"
  const prefixUsed = text.match(
    /\b(?:used|consumed|terpakai|dipakai|tergunakan)\s*[:=]?\s*(\d{1,3}(?:[.,]\d+)?)\s*%/i,
  );
  if (prefixUsed) {
    const raw = Number(prefixUsed[1].replace(",", "."));
    if (raw >= 0 && raw <= 100) {
      return {
        remainingPct: clampRemainingPct(100 - raw),
        convertedFromUsedPct: raw,
      };
    }
  }

  // 3. Bare percentage (e.g. "5h 40%", "7d 25%", "30%") -> treated as % left
  const bare = text.match(/\b(\d{1,3}(?:[.,]\d+)?)\s*%/);
  if (bare) {
    const raw = Number(bare[1].replace(",", "."));
    if (raw >= 0 && raw <= 100) {
      return { remainingPct: clampRemainingPct(raw), convertedFromUsedPct: null };
    }
  }

  return null;
}

function detectExplicitScope(text: string): ParsedResetScope | null {
  // A countdown like "Resets in 7h" is a duration, not a weekly heading.
  text = text.replace(/\b(?:in|dalam)\s+\d+\s*(?:h|j|jam|hours?)\b/gi, "");
  const hasShort = SHORT_SCOPE_HINT_REGEX.test(text);
  const hasWeekly = WEEKLY_SCOPE_HINT_REGEX.test(text);
  if (hasShort && !hasWeekly) return "short";
  if (hasWeekly && !hasShort) return "weekly";
  return null;
}

function splitPasteSegments(trimmed: string): string[] {
  const rawLines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const segments: string[] = [];
  for (const line of rawLines) {
    const hasBothScopes =
      SHORT_SCOPE_HINT_REGEX.test(line) && WEEKLY_SCOPE_HINT_REGEX.test(line);
    if (hasBothScopes && /[;|/\u00b7]/.test(line)) {
      const parts = line
        .split(/[;|/\u00b7]/)
        .map((part) => part.trim())
        .filter(Boolean);
      segments.push(...parts);
    } else if (hasBothScopes && /,(?=\s*(?:5h|3h|7d|7h|mingguan|weekly|session|sesi)\b)/i.test(line)) {
      const parts = line
        .split(/,(?=\s*(?:5h|3h|7d|7h|mingguan|weekly|session|sesi)\b)/i)
        .map((part) => part.trim())
        .filter(Boolean);
      segments.push(...parts);
    } else {
      segments.push(line);
    }
  }
  return segments;
}

function mergePatch(
  existing: ParsedWindowQuotaPatch | null,
  incoming: Partial<ParsedWindowQuotaPatch>,
): ParsedWindowQuotaPatch {
  const keepExistingPct =
    existing?.remainingPct !== undefined && existing?.remainingPct !== null;
  const hasIncomingPct =
    incoming.remainingPct !== undefined && incoming.remainingPct !== null;

  return {
    // Keep the first parsed timestamp/percentage per scope so secondary sub-model rows
    // (e.g. "Sonnet only" pasted beneath "All models") never overwrite the primary limit.
    resetsAt: existing?.resetsAt ?? incoming.resetsAt ?? null,
    remainingPct: keepExistingPct
      ? existing.remainingPct
      : hasIncomingPct
        ? incoming.remainingPct!
        : null,
    convertedFromUsedPct: keepExistingPct
      ? existing.convertedFromUsedPct
      : hasIncomingPct
        ? (incoming.convertedFromUsedPct ?? null)
        : null,
    suggestHitLimit: Boolean(
      existing?.suggestHitLimit || incoming.suggestHitLimit,
    ),
  };
}

/**
 * Parses single-line or multi-line AI usage pastes into structured `short` (5h) and/or
 * `weekly` (7d) updates containing reset timestamps, remaining percentages, or both.
 *
 * Supports:
 * - Reset time + `% left` (e.g. `"20% left · Resets in 2h 15m"`)
 * - Reset time + `% used` auto-converted to `% left` (e.g. `"64% used · Resets in 2 hr 14 min"`)
 * - Multi-line copy-paste directly from usage pages containing both 5h and 7d sections
 * - Percentage-only updates (e.g. `"40% left"`, `"5h 30% | 7d 25%"`)
 *
 * Input length is capped at 500 characters to guard against ReDoS on untrusted pastes.
 */
export function parseSmartQuotaPaste(
  rawText: string,
  now: Date,
  fallbackScope: ParsedResetScope = "short",
): ParsedSmartQuotaPaste | null {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.length > MAX_PASTE_LENGTH) return null;

  const segments = splitPasteSegments(trimmed);
  let shortPatch: ParsedWindowQuotaPatch | null = null;
  let weeklyPatch: ParsedWindowQuotaPatch | null = null;
  let currentSectionScope: ParsedResetScope | null = null;

  for (const segment of segments) {
    const explicitScope = detectExplicitScope(segment);
    if (explicitScope) {
      currentSectionScope = explicitScope;
    }

    const parsedPct = extractRemainingPercent(segment);
    // Avoid misparsing leading window labels like "5h 40% left" or "7d: 25% left" as "+5h"/"+7d" durations.
    const textForReset =
      parsedPct !== null || /\b(?:reset|resets|unlock|unlocks)\b|[:\-–—]/i.test(segment)
        ? segment.replace(LEADING_SCOPE_PREFIX_REGEX, "")
        : segment;
    const parsedReset = parsePlatformResetText(textForReset, now);
    if (!parsedReset && !parsedPct) {
      continue;
    }

    const targetScope: ParsedResetScope =
      explicitScope ??
      currentSectionScope ??
      (fallbackScope === "weekly" ? "weekly" : parsedReset?.targetScope ?? fallbackScope);

    const suggestHitLimit =
      Boolean(parsedReset?.suggestHitLimit) ||
      HIT_LIMIT_HINT_REGEX.test(segment) ||
      parsedPct?.remainingPct === 0;

    const incoming: Partial<ParsedWindowQuotaPatch> = {
      resetsAt: parsedReset?.resetsAt ?? null,
      remainingPct: parsedPct?.remainingPct ?? null,
      convertedFromUsedPct: parsedPct?.convertedFromUsedPct ?? null,
      suggestHitLimit,
    };

    if (targetScope === "weekly") {
      weeklyPatch = mergePatch(weeklyPatch, incoming);
    } else {
      shortPatch = mergePatch(shortPatch, incoming);
    }
  }

  if (!shortPatch && !weeklyPatch) {
    return null;
  }

  return { short: shortPatch, weekly: weeklyPatch };
}
