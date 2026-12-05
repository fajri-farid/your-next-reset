"use client";

import { CheckCircle2 } from "lucide-react";
import type { ParsedResetInput } from "@/features/tracker/engine/smart-paste";
import type { Locale } from "@/lib/i18n";
import { formatClockHHMM, formatWeekdayClock } from "@/lib/time/format";

interface SmartPasteInputProps {
  value: string;
  onChange: (value: string) => void;
  parsed: ParsedResetInput | null;
  locale: Locale;
  label: string;
  placeholder: string;
  matchedLabel: string;
  scopeShortLabel: string;
  scopeWeeklyLabel: string;
}

/**
 * Input field that parses pasted AI app reset text in real time and previews
 * the detected reset timestamp and target scope (short vs weekly).
 */
export function SmartPasteInput({
  value,
  onChange,
  parsed,
  locale,
  label,
  placeholder,
  matchedLabel,
  scopeShortLabel,
  scopeWeeklyLabel,
}: SmartPasteInputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="nr-smart-paste" className="text-xs font-semibold text-ink">
        {label}
      </label>
      <input
        id="nr-smart-paste"
        type="text"
        maxLength={500}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-muted/70"
      />
      {parsed ? (
        <div className="flex items-center gap-2 rounded-lg border border-status-ready/40 bg-status-ready/12 px-3 py-2 text-xs text-ink">
          <CheckCircle2
            className="size-3.5 shrink-0 text-status-ready"
            aria-hidden="true"
          />
          <span>
            {matchedLabel}{" "}
            <strong className="nr-tabular font-mono">
              {parsed.targetScope === "weekly"
                ? formatWeekdayClock(parsed.resetsAt, locale)
                : formatClockHHMM(parsed.resetsAt)}
            </strong>{" "}
            (
            {parsed.targetScope === "weekly"
              ? scopeWeeklyLabel
              : scopeShortLabel}
            )
          </span>
        </div>
      ) : null}
    </div>
  );
}
