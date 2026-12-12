"use client";

import { useId } from "react";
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
  scopeShortLabel?: string;
  scopeWeeklyLabel?: string;
  showScope?: boolean;
}

/**
 * Input field that parses pasted AI app reset text in real time and previews
 * the detected reset timestamp (and optional short/weekly scope).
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
  showScope = true,
}: SmartPasteInputProps) {
  const inputId = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-xs font-semibold text-ink">
        {label}
      </label>
      <input
        id={inputId}
        type="text"
        maxLength={500}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-w-0 rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-muted/70"
      />
      {parsed ? (
        <div className="flex items-center gap-2 rounded-lg border border-status-ready/40 bg-status-ready/12 px-3 py-2 text-xs text-ink">
          <CheckCircle2
            className="size-3.5 shrink-0 text-status-ready"
            aria-hidden="true"
          />
          <span className="min-w-0">
            {matchedLabel}{" "}
            <strong className="nr-tabular font-mono">
              {!showScope || parsed.targetScope === "weekly"
                ? formatWeekdayClock(parsed.resetsAt, locale)
                : formatClockHHMM(parsed.resetsAt)}
            </strong>
            {showScope && scopeShortLabel && scopeWeeklyLabel
              ? ` (${
                  parsed.targetScope === "weekly"
                    ? scopeWeeklyLabel
                    : scopeShortLabel
                })`
              : ""}
          </span>
        </div>
      ) : null}
    </div>
  );
}
