"use client";

import { useId } from "react";
import { CheckCircle2, X } from "lucide-react";
import type {
  ParsedSmartQuotaPaste,
  ParsedWindowQuotaPatch,
} from "@/features/tracker/engine/quota-paste";
import {
  getQuotaTone,
  type QuotaTone,
} from "@/features/tracker/engine/quota-remaining";
import type { ParsedResetInput } from "@/features/tracker/engine/smart-paste";
import type { Locale } from "@/lib/i18n";
import { formatClockHHMM, formatWeekdayClock } from "@/lib/time/format";

interface SmartPasteInputProps {
  value: string;
  onChange: (value: string) => void;
  parsed?: ParsedResetInput | null;
  quotaBundle?: ParsedSmartQuotaPaste | null;
  locale: Locale;
  label: string;
  placeholder: string;
  matchedLabel: string;
  scopeShortLabel?: string;
  scopeWeeklyLabel?: string;
  quotaLeftSuffix?: string;
  convertedFromPrefix?: string;
  convertedUsedSuffix?: string;
  clearLabel?: string;
  showScope?: boolean;
  multiline?: boolean;
}

const PCT_BADGE_TONE: Record<QuotaTone, string> = {
  healthy: "border-status-ready/40 bg-status-ready/14 text-status-ready",
  low: "border-status-soon/45 bg-status-soon/14 text-status-soon",
  critical: "border-status-limit/45 bg-status-limit/14 text-status-limit",
};

interface DetectedRowProps {
  patch: ParsedWindowQuotaPatch;
  scope: "short" | "weekly";
  locale: Locale;
  scopeLabel: string;
  leftSuffix: string;
  convertedFromPrefix: string;
  convertedUsedSuffix: string;
}

function DetectedPatchRow({
  patch,
  scope,
  locale,
  scopeLabel,
  leftSuffix,
  convertedFromPrefix,
  convertedUsedSuffix,
}: DetectedRowProps) {
  const tone =
    patch.remainingPct !== null ? getQuotaTone(patch.remainingPct) : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="inline-flex min-w-9 items-center justify-center rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink">
          {scopeLabel}
        </span>
        {patch.resetsAt ? (
          <span className="nr-tabular font-mono text-xs font-semibold text-ink">
            {scope === "weekly"
              ? formatWeekdayClock(patch.resetsAt, locale)
              : formatClockHHMM(patch.resetsAt)}
          </span>
        ) : null}
      </div>

      {patch.remainingPct !== null && tone ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`nr-tabular inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap ${PCT_BADGE_TONE[tone]}`}
          >
            {patch.remainingPct}% {leftSuffix}
          </span>
          {patch.convertedFromUsedPct !== null ? (
            <span className="nr-tabular text-[11px] text-ink-muted">
              ({convertedFromPrefix} {patch.convertedFromUsedPct}%{" "}
              {convertedUsedSuffix})
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Input field that parses pasted AI app reset text (and optional remaining/used `%`
 * snapshots across 5h and 7d windows) in real time and previews structured results.
 */
export function SmartPasteInput({
  value,
  onChange,
  parsed = null,
  quotaBundle = null,
  locale,
  label,
  placeholder,
  matchedLabel,
  scopeShortLabel = "5h",
  scopeWeeklyLabel = "7d",
  quotaLeftSuffix = "left",
  convertedFromPrefix = "from",
  convertedUsedSuffix = "used",
  clearLabel,
  showScope = true,
  multiline = false,
}: SmartPasteInputProps) {
  const inputId = useId();
  const hasBundleMatch = Boolean(quotaBundle?.short || quotaBundle?.weekly);
  const cleanMatchedHeading = matchedLabel.replace(/:\s*$/, "");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-semibold text-ink">
          {label}
        </label>
        {value.length > 0 ? (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={clearLabel ?? (locale === "id" ? "Bersihkan" : "Clear")}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <X className="size-3" aria-hidden="true" />
            <span>{clearLabel ?? (locale === "id" ? "Hapus" : "Clear")}</span>
          </button>
        ) : null}
      </div>

      {multiline ? (
        <textarea
          id={inputId}
          rows={2}
          maxLength={500}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="nr-auto-textarea min-w-0 rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-muted/70 focus-visible:outline-offset-0"
        />
      ) : (
        <input
          id={inputId}
          type="text"
          maxLength={500}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full min-w-0 rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-muted/70 focus-visible:outline-offset-0"
        />
      )}

      {hasBundleMatch ? (
        <div className="overflow-hidden rounded-xl border border-status-ready/35 bg-status-ready/8">
          <div className="flex items-center gap-1.5 border-b border-status-ready/20 px-3 py-1.5">
            <CheckCircle2
              className="size-3.5 shrink-0 text-status-ready"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold text-status-ready">
              {cleanMatchedHeading}
            </span>
          </div>
          <div className="divide-y divide-status-ready/15">
            {quotaBundle?.short ? (
              <DetectedPatchRow
                patch={quotaBundle.short}
                scope="short"
                locale={locale}
                scopeLabel={scopeShortLabel}
                leftSuffix={quotaLeftSuffix}
                convertedFromPrefix={convertedFromPrefix}
                convertedUsedSuffix={convertedUsedSuffix}
              />
            ) : null}
            {quotaBundle?.weekly ? (
              <DetectedPatchRow
                patch={quotaBundle.weekly}
                scope="weekly"
                locale={locale}
                scopeLabel={scopeWeeklyLabel}
                leftSuffix={quotaLeftSuffix}
                convertedFromPrefix={convertedFromPrefix}
                convertedUsedSuffix={convertedUsedSuffix}
              />
            ) : null}
          </div>
        </div>
      ) : parsed ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-status-ready/35 bg-status-ready/8 px-3 py-2 text-xs text-ink">
          <span className="inline-flex items-center gap-1.5 font-medium text-status-ready">
            <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{cleanMatchedHeading}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <strong className="nr-tabular font-mono font-semibold text-ink">
              {!showScope || parsed.targetScope === "weekly"
                ? formatWeekdayClock(parsed.resetsAt, locale)
                : formatClockHHMM(parsed.resetsAt)}
            </strong>
            {showScope && scopeShortLabel && scopeWeeklyLabel ? (
              <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted">
                {parsed.targetScope === "weekly"
                  ? scopeWeeklyLabel
                  : scopeShortLabel}
              </span>
            ) : null}
          </span>
        </div>
      ) : null}
    </div>
  );
}
