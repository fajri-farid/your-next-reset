import { WeeklyQuotaPaceLine } from "@/features/tracker/components/WeeklyQuotaPaceLine";
import type { EffectiveWindowReset } from "@/features/tracker/engine/effective-reset";
import {
  formatQuotaAge,
  type EffectiveQuotaSnapshot,
  type QuotaTone,
  type WeeklyQuotaPace,
} from "@/features/tracker/engine/quota-remaining";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatDurationShort, formatWeekdayClock } from "@/lib/time/format";

const QUOTA_PILL_TONE: Record<QuotaTone, string> = {
  healthy: "border-status-ready/40 bg-status-ready/12 text-status-ready",
  low: "border-status-soon/45 bg-status-soon/14 text-status-soon",
  critical: "border-status-limit/45 bg-status-limit/14 text-status-limit",
};

interface WeeklyQuotaSummaryProps {
  reset: EffectiveWindowReset;
  quota: EffectiveQuotaSnapshot | null;
  pace: WeeklyQuotaPace | null;
  locale: Locale;
  compact?: boolean;
}

/** Keeps the weekly reset, balance, and planning estimate together on both cards. */
export function WeeklyQuotaSummary({ reset, quota, pace, locale, compact = false }: WeeklyQuotaSummaryProps) {
  const t = getDictionary(locale);
  const sourceLabels = {
    normal: null,
    global: t.specialResets.sourceGlobal,
    banked: t.specialResets.sourceBanked,
    voucher: t.specialResets.sourceVoucher,
  };
  const sourceLabel = sourceLabels[reset.source];
  const resetAt = reset.resetsAt;
  const pillSize = compact ? "h-4 px-1.5" : "h-5 px-2";

  return (
    <>
      <div className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-ink-muted ${
        compact ? "font-mono text-[11px]" : "text-xs"
      }`}>
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span>{t.accountsSection.weeklyHorizon}</span>
          {quota ? (
            <span
              title={`${t.quota.checkedPrefix} ${formatQuotaAge(quota.ageMinutes, locale)}`}
              className={`nr-tabular inline-flex items-center rounded-full border font-mono text-[10px] font-semibold whitespace-nowrap ${pillSize} ${QUOTA_PILL_TONE[quota.tone]} ${
                quota.isStale && !compact ? "opacity-80" : ""
              }`}
            >
              {quota.remainingPct}% {t.quota.leftSuffix}
            </span>
          ) : null}
          {sourceLabel ? (
            <span className={`inline-flex items-center rounded-full border border-accent/40 bg-accent/10 font-mono text-[10px] font-semibold whitespace-nowrap text-accent ${pillSize}`}>
              {sourceLabel}
            </span>
          ) : null}
        </span>
        {resetAt || !compact ? (
          <span className={`nr-tabular font-mono ${compact ? "font-semibold text-ink" : ""}`}>
            {resetAt ? formatWeekdayClock(resetAt, locale) : t.accountsSection.weeklyReady}
            {resetAt && !compact ? ` · ${formatDurationShort(Math.ceil(reset.remainingMs / 60_000), locale)}` : null}
          </span>
        ) : null}
      </div>
      <WeeklyQuotaPaceLine pace={pace} locale={locale} />
    </>
  );
}
