import { ArrowRight, CheckCircle2, Clock3, ExternalLink, Play } from "lucide-react";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type { AccountConfig, GlobalResetEvent } from "@/features/accounts/types";
import type { SayHiPlanRow } from "@/features/planner/engine/say-hi";
import {
  isSayHiActionSatisfied,
  resolveDisplayAccountLabels,
} from "@/features/planner/engine/saved-plans";
import { formatPlanClock } from "@/features/planner/utils/planner-clock";
import { ReminderMenuButton } from "@/features/tracker/components/ReminderMenuButton";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatDurationShort } from "@/lib/time/format";

/** Shows suggested actions first, followed by accounts already active, fixed, or blocked. */
export function SayHiPlanResults({
  rows,
  now,
  workAt,
  locale,
  saved = false,
  accounts,
  globalResets,
  onStartAccount,
  onDownloadedIcs,
}: {
  rows: readonly SayHiPlanRow[];
  now: Date;
  workAt: Date;
  locale: Locale;
  saved?: boolean;
  accounts?: readonly AccountConfig[];
  globalResets?: readonly GlobalResetEvent[];
  onStartAccount?: (account: AccountConfig) => void;
  onDownloadedIcs?: () => void;
}) {
  const dict = getDictionary(locale);
  const copy = dict.sayHiPlanner;
  const accountById = accounts
    ? new Map(accounts.map((acc) => [acc.id, acc]))
    : null;
  const displayLabels = accounts ? resolveDisplayAccountLabels(accounts) : null;

  return (
    <div className="min-w-0">
      {!saved && <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Clock3 aria-hidden="true" className="size-4 text-accent" />{copy.results}
      </h3>}
      <ol className="grid gap-2">
        {rows.map((row) => {
          const minutes = row.resetAt ? Math.max(0, Math.floor((+row.resetAt - +workAt) / 60_000)) : 0;
          const isSayHiRow = row.kind === "say-hi" || row.kind === "say-hi-now";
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

          const liveAccount = accountById?.get(row.account.id) ?? null;
          const isSatisfied =
            isSayHiRow &&
            liveAccount !== null &&
            isSayHiActionSatisfied(liveAccount, globalResets, workAt, now);
          const liveReady =
            isSayHiRow &&
            !isSatisfied &&
            liveAccount !== null &&
            deriveAccountAvailability(liveAccount, globalResets, now).status === "READY";
          const isDueNow =
            isSayHiRow &&
            !isSatisfied &&
            row.pingAt !== null &&
            row.pingAt.getTime() <= now.getTime();
          const showCalendar =
            isSayHiRow &&
            !isSatisfied &&
            row.pingAt !== null &&
            row.pingAt.getTime() > now.getTime();
          const showActionBar =
            isSatisfied || (liveReady && Boolean(onStartAccount)) || showCalendar;

          const displayLabel =
            displayLabels?.get(row.account.id) ?? row.account.label;

          return (
            <li key={row.account.id} className="rounded-xl border border-border bg-surface-elevated/65 p-3">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{displayLabel}</p>
                  {displayLabel !== PROVIDER_PRESETS[row.account.provider].displayName && (
                    <p className="text-xs text-ink-muted">{PROVIDER_PRESETS[row.account.provider].displayName}</p>
                  )}
                </div>
                <p className={`max-w-full text-sm font-semibold ${isSatisfied ? "text-status-ready" : row.pingAt ? "text-accent" : row.kind === "blocked" ? "text-status-limit" : "text-ink-muted"}`}>
                  {action}{showPing && row.pingAt && (
                    <> <time dateTime={row.pingAt.toISOString()} className="nr-tabular inline-block font-mono text-base">{formatPlanClock(row.pingAt, now, locale)}</time></>
                  )}
                </p>
              </div>
              {row.resetAt && (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                  <span>{copy.resets} <time dateTime={row.resetAt.toISOString()} className="nr-tabular font-mono font-medium text-ink">{formatPlanClock(row.resetAt, now, locale)}</time></span>{" "}
                  <ArrowRight aria-hidden="true" className="size-3" />
                  <span>{+row.resetAt === +workAt ? copy.resetsAtStart : `${formatDurationShort(minutes, locale)} ${copy.timeAtStart}`}</span>
                </div>
              )}
              {row.kind === "blocked" && (
                <p className="mt-2 text-xs text-ink-muted">
                  {blockReason && `${blockReason} · `}
                  {row.unlockAt ? `${copy.unlocks} ${formatPlanClock(row.unlockAt, now, locale)}` : blockReason ? copy.unknownUnlock : copy.noWindow}
                </p>
              )}
              {row.kind === "fixed" && !row.resetAt && <p className="mt-2 text-xs text-ink-muted">{copy.recordReset}</p>}
              {row.kind === "active" && <p className="mt-1 text-xs text-ink-muted">{row.quotaPct === undefined ? copy.unknownQuota : `${row.quotaPct}% ${copy.recordedQuota}`}</p>}
              {adjustment && (
                <p className="mt-1 text-xs text-ink-muted">
                  {adjustment}{row.pingAt && row.resetAt && +row.resetAt !== +row.targetResetAt && (
                    <> {copy.requestedReset} <time dateTime={row.targetResetAt.toISOString()}>{formatPlanClock(row.targetResetAt, now, locale)}</time>.</>
                  )}
                </p>
              )}
              {row.staggerMissed && <p className="mt-1 text-xs text-ink-muted">{copy.staggerMissed}</p>}

              {showActionBar && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/65 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isSatisfied ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-status-ready/40 bg-status-ready/12 px-2.5 py-1 text-xs font-semibold text-status-ready">
                        <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" />
                        <span>{copy.startedBadge}</span>
                      </span>
                    ) : liveReady && liveAccount && onStartAccount ? (
                      <button
                        type="button"
                        onClick={() => onStartAccount(liveAccount)}
                        className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isDueNow
                            ? "bg-accent text-accent-ink hover:bg-accent/85"
                            : "border border-border bg-surface text-ink hover:border-accent/60 hover:text-accent"
                        }`}
                      >
                        {liveAccount.launcherUrl ? (
                          <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                        ) : (
                          <Play aria-hidden="true" className="size-3.5 shrink-0" />
                        )}
                        <span>{liveAccount.launcherUrl ? copy.openAndSayHi : copy.startSayHi}</span>
                      </button>
                    ) : null}
                  </div>

                  {showCalendar && row.pingAt ? (
                    <ReminderMenuButton
                      accountLabel={displayLabel}
                      eventTitle={`${dict.reminders.eventPingPrefix} ${displayLabel}`}
                      startAt={row.pingAt}
                      uidSeed={`say-hi-${row.account.id}`}
                      locale={locale}
                      onDownloadedIcs={onDownloadedIcs}
                    />
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
