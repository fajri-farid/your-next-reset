import { formatQuotaAge, type WeeklyQuotaPace } from "@/features/tracker/engine/quota-remaining";
import { getDictionary, type Locale } from "@/lib/i18n";

const percentFormatters = {
  en: new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 }),
  id: new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 }),
};

/** Shows the weekly planning estimate with a visible age for older check-ins. */
export function WeeklyQuotaPaceLine({ pace, locale }: {
  pace: WeeklyQuotaPace | null;
  locale: Locale;
}) {
  if (!pace) return null;

  const t = getDictionary(locale).quota;
  const formatPercent = percentFormatters[locale];
  const formatted = formatPercent.format(pace.percent / 100);
  const dailyEstimate = pace.percent < 0.1 ? `<${formatPercent.format(0.001)}` : `≈${formatted}`;
  const label = pace.kind === "daily"
    ? t.weeklyPaceDaily.replace("{quota}", dailyEstimate)
    : t.weeklyPaceUntilReset.replace("{quota}", formatted);

  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-ink-muted">
      <span className="nr-tabular font-medium text-ink">{label}</span>
      {pace.staleAgeMinutes !== null ? (
        <span>{t.checkedPrefix} {formatQuotaAge(pace.staleAgeMinutes, locale)}</span>
      ) : null}
    </p>
  );
}
