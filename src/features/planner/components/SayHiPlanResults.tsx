import { ArrowRight, Clock3 } from "lucide-react";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type { SayHiPlanRow } from "@/features/planner/engine/say-hi";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatClockHHMM, formatDurationShort, toDateTimeLocalValue } from "@/lib/time/format";

function planClock(date: Date, now: Date, locale: Locale): string {
  const seconds = date.getSeconds();
  const clock = formatClockHHMM(date) + (seconds ? `:${String(seconds).padStart(2, "0")}` : "");
  if (toDateTimeLocalValue(date).slice(0, 10) === toDateTimeLocalValue(now).slice(0, 10)) return clock;
  const day = date.toLocaleDateString(locale === "id" ? "id-ID" : "en-US", {
    day: "numeric", month: "short", ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
  return `${day} · ${clock}`;
}

/** Shows suggested actions first, followed by accounts already active, fixed, or blocked. */
export function SayHiPlanResults({ rows, now, workAt, locale, saved = false }: {
  rows: readonly SayHiPlanRow[];
  now: Date;
  workAt: Date;
  locale: Locale;
  saved?: boolean;
}) {
  const copy = getDictionary(locale).sayHiPlanner;
  return (
    <div className="min-w-0">
      {!saved && <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Clock3 aria-hidden="true" className="size-4 text-accent" />{copy.results}
      </h3>}
      <ol className="grid gap-2">
        {rows.map((row) => {
          const minutes = row.resetAt ? Math.max(0, Math.floor((+row.resetAt - +workAt) / 60_000)) : 0;
          const showPing = row.kind === "say-hi" || (saved && row.kind === "say-hi-now");
          const action = showPing ? copy.sayHi
            : row.kind === "say-hi-now" ? copy.sayHiNow
              : row.kind === "active" ? copy.active
                : row.kind === "fixed" ? copy.fixed : copy.unavailable;
          const blockReason = row.block === "both" ? copy.bothLimits
            : row.block === "weekly" ? copy.weeklyLimit : row.block === "short" ? copy.shortLimit : null;
          const adjustment = row.adjustment === "rounding" ? copy.rounded
            : row.adjustment === "scheduled" ? copy.scheduledReset
              : row.adjustment === "timing" ? copy.timingChanged : null;
          return (
            <li key={row.account.id} className="rounded-xl border border-border bg-surface-elevated/65 p-3">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{row.account.label}</p>
                  {row.account.label !== PROVIDER_PRESETS[row.account.provider].displayName && (
                    <p className="text-xs text-ink-muted">{PROVIDER_PRESETS[row.account.provider].displayName}</p>
                  )}
                </div>
                <p className={`max-w-full text-sm font-semibold ${row.pingAt ? "text-accent" : row.kind === "blocked" ? "text-status-limit" : "text-ink-muted"}`}>
                  {action}{showPing && row.pingAt && (
                    <> <time dateTime={row.pingAt.toISOString()} className="nr-tabular inline-block font-mono text-base">{planClock(row.pingAt, now, locale)}</time></>
                  )}
                </p>
              </div>
              {row.resetAt && (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                  <span>{copy.resets} <time dateTime={row.resetAt.toISOString()} className="nr-tabular font-mono font-medium text-ink">{planClock(row.resetAt, now, locale)}</time></span>{" "}
                  <ArrowRight aria-hidden="true" className="size-3" />
                  <span>{+row.resetAt === +workAt ? copy.resetsAtStart : `${formatDurationShort(minutes, locale)} ${copy.timeAtStart}`}</span>
                </div>
              )}
              {row.kind === "blocked" && (
                <p className="mt-2 text-xs text-ink-muted">
                  {blockReason && `${blockReason} · `}
                  {row.unlockAt ? `${copy.unlocks} ${planClock(row.unlockAt, now, locale)}` : blockReason ? copy.unknownUnlock : copy.noWindow}
                </p>
              )}
              {row.kind === "fixed" && !row.resetAt && <p className="mt-2 text-xs text-ink-muted">{copy.recordReset}</p>}
              {row.kind === "active" && <p className="mt-1 text-xs text-ink-muted">{row.quotaPct === undefined ? copy.unknownQuota : `${row.quotaPct}% ${copy.recordedQuota}`}</p>}
              {adjustment && (
                <p className="mt-1 text-xs text-ink-muted">
                  {adjustment}{row.pingAt && row.resetAt && +row.resetAt !== +row.targetResetAt && (
                    <> {copy.requestedReset} <time dateTime={row.targetResetAt.toISOString()}>{planClock(row.targetResetAt, now, locale)}</time>.</>
                  )}
                </p>
              )}
              {row.staggerMissed && <p className="mt-1 text-xs text-ink-muted">{copy.staggerMissed}</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
