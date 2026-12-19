"use client";

import { Trash2 } from "lucide-react";
import { QuotaPresetInput } from "@/features/tracker/components/QuotaPresetInput";
import type { Dictionary } from "@/lib/i18n";

interface QuickQuotaSectionProps {
  label: string;
  draftPct: number | null;
  leftSuffix: string;
  customPlaceholder: string;
  applyLabel: string;
  clearLabel: string;
  onSelectPct: (pct: number) => void;
  onClear: () => void;
}

/** Shared optional remaining-quota (`% left`) section used in both Short and Weekly tabs. */
export function QuickQuotaSection({
  label,
  draftPct,
  leftSuffix,
  customPlaceholder,
  applyLabel,
  clearLabel,
  onSelectPct,
  onClear,
}: QuickQuotaSectionProps) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-border/70 pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink">{label}</span>
        {draftPct !== null ? (
          <span className="nr-tabular font-mono text-xs font-semibold text-accent">
            {draftPct}% {leftSuffix}
          </span>
        ) : null}
      </div>
      <QuotaPresetInput
        currentPct={draftPct}
        leftSuffix={leftSuffix}
        customPlaceholder={customPlaceholder}
        applyLabel={applyLabel}
        clearLabel={clearLabel}
        showClear={draftPct !== null}
        nestedInForm
        onSelectPct={onSelectPct}
        onClear={onClear}
      />
    </div>
  );
}

interface QuickWeeklyFieldsProps {
  dict: Dictionary["quickModal"];
  applyCustomLabel: string;
  weeklyDaysLabel: string;
  weeklyDateTime: string;
  weeklyQuotaDraft: number | null;
  hasExistingWeeklyReset: boolean;
  onChangeDateTime: (value: string) => void;
  onSelectQuota: (pct: number) => void;
  onClearQuota: () => void;
  onClearWeekly: () => void;
}

/** 7-day reset datetime picker, weekly `% left` input, and clear button for `QuickInputDialog`. */
export function QuickWeeklyFields({
  dict,
  applyCustomLabel,
  weeklyDaysLabel,
  weeklyDateTime,
  weeklyQuotaDraft,
  hasExistingWeeklyReset,
  onChangeDateTime,
  onSelectQuota,
  onClearQuota,
  onClearWeekly,
}: QuickWeeklyFieldsProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="nr-weekly-dt" className="text-xs font-semibold text-ink">
          {dict.weeklyDateTimeLabel}
        </label>
        <input
          id="nr-weekly-dt"
          type="datetime-local"
          value={weeklyDateTime}
          onChange={(e) => onChangeDateTime(e.target.value)}
          className="nr-tabular w-full rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-sm text-ink"
        />
        <span className="text-xs text-ink-muted">{dict.weeklyHint}</span>
      </div>

      <QuickQuotaSection
        label={`${dict.quotaOptionalLabel} (${weeklyDaysLabel})`}
        draftPct={weeklyQuotaDraft}
        leftSuffix={dict.quotaLeftSuffix}
        customPlaceholder={dict.quotaOptionalPlaceholder}
        applyLabel={applyCustomLabel}
        clearLabel={dict.quotaClearButton}
        onSelectPct={onSelectQuota}
        onClear={onClearQuota}
      />

      {hasExistingWeeklyReset ? (
        <button
          type="button"
          onClick={onClearWeekly}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-status-limit/40 bg-status-limit/12 px-3 py-1.5 text-xs font-semibold text-status-limit transition-colors hover:bg-status-limit/20"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          {dict.clearWeekly}
        </button>
      ) : null}
    </div>
  );
}
