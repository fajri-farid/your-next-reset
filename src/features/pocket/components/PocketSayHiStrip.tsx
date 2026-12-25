"use client";

import { useId, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Play,
} from "lucide-react";
import type {
  AccountConfig,
  GlobalResetEvent,
  SavedSayHiPlanRecord,
} from "@/features/accounts/types";
import { collectPlannedSayHiActions } from "@/features/planner/engine/saved-plans";
import { formatPlanClock } from "@/features/planner/utils/planner-clock";
import { ReminderMenuButton } from "@/features/tracker/components/ReminderMenuButton";
import { getDictionary, type Locale } from "@/lib/i18n";

interface PocketSayHiStripProps {
  sayHiPlans: readonly SavedSayHiPlanRecord[] | undefined;
  accounts: readonly AccountConfig[];
  globalResets: readonly GlobalResetEvent[] | undefined;
  now: Date;
  locale: Locale;
  onStartAccount: (account: AccountConfig) => void;
  onDownloadedIcs: () => void;
}

/**
 * Ultra-compact, collapsible 1-row Say Hi strip on `/pocket` that keeps account timer
 * cards above the fold while surfacing the next due/upcoming Say Hi action in 1 tap.
 * Renders nothing when no active Say Hi plans exist.
 */
export function PocketSayHiStrip({
  sayHiPlans,
  accounts,
  globalResets,
  now,
  locale,
  onStartAccount,
  onDownloadedIcs,
}: PocketSayHiStripProps) {
  const listId = useId();
  const [expanded, setExpanded] = useState(false);

  const actions = collectPlannedSayHiActions({
    sayHiPlans,
    accounts,
    globalResets,
    now,
  }).filter((action) => action.liveAccount !== null);
  if (actions.length === 0) return null;

  const dict = getDictionary(locale);
  const copy = dict.sayHiPlanner;
  const pending = actions.filter((action) => !action.isSatisfied);
  const allStarted = pending.length === 0;
  const nextAction = pending[0] ?? actions[0];
  const extraCount = Math.max(0, pending.length - 1);

  if (allStarted) {
    return (
      <section
        aria-label={copy.pocketTitle}
        className="nr-card flex items-center justify-between gap-2 border-l-2 border-l-status-ready px-3 py-2 text-xs"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-status-ready">
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{copy.pocketAllStarted}</span>
        </span>
        <span className="nr-tabular shrink-0 font-mono text-[11px] text-ink-muted">
          {copy.pocketWorkPrefix} {formatPlanClock(nextAction.workAt, now, locale)}
        </span>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="pocket-say-hi-heading"
      className={`nr-card border-l-2 ${
        nextAction.isDueNow
          ? "border-l-accent bg-accent/6"
          : "border-l-accent/70"
      }`}
    >
      <div className="flex items-center gap-1.5 px-3 py-2">
        <button
          id="pocket-say-hi-heading"
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
        >
          <CalendarClock
            className="size-4 shrink-0 text-accent"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink">
            {nextAction.isDueNow ? (
              <span className="text-accent">{copy.dueNowBadge}</span>
            ) : (
              <span className="nr-tabular font-mono text-accent">
                {copy.sayHi} {formatPlanClock(nextAction.pingAt, now, locale)}
              </span>
            )}
            <span className="text-ink-muted"> · </span>
            <span>{nextAction.accountLabel}</span>
          </span>
          {extraCount > 0 ? (
            <span className="nr-tabular shrink-0 rounded-full border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted">
              +{extraCount}
            </span>
          ) : null}
          <ChevronDown
            className={`size-4 shrink-0 text-ink-muted transition-transform ${
              expanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {nextAction.isDueNow && nextAction.canStartNow && nextAction.liveAccount ? (
          <button
            type="button"
            onClick={() => onStartAccount(nextAction.liveAccount!)}
            aria-label={`${nextAction.liveAccount.launcherUrl ? copy.openAndSayHi : copy.startSayHi} · ${nextAction.accountLabel}`}
            className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-accent px-2.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            {nextAction.liveAccount.launcherUrl ? (
              <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Play className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{copy.sayHi}</span>
          </button>
        ) : null}
      </div>

      {expanded ? (
        <div id={listId} className="border-t border-border/75 px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-muted">
            <span className="font-medium">{copy.pocketTitle}</span>
            <span className="nr-tabular font-mono">
              {copy.pocketWorkPrefix}{" "}
              {formatPlanClock(nextAction.workAt, now, locale)}
            </span>
          </div>

          <ul role="list" className="divide-y divide-border/60 p-0">
            {pending.map((action) => (
              <li
                key={`${action.planId}-${action.accountId}-${action.pingAt.getTime()}`}
                className="flex items-center justify-between gap-2 py-1.5 first:pt-0.5 last:pb-0.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink">
                    {action.accountLabel}
                  </p>
                  <p className="nr-tabular font-mono text-[11px] text-ink-muted">
                    {action.isDueNow ? (
                      <span className="font-semibold text-accent">
                        {copy.dueNowBadge}
                      </span>
                    ) : (
                      <time dateTime={action.pingAt.toISOString()}>
                        {copy.sayHi} {formatPlanClock(action.pingAt, now, locale)}
                      </time>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {action.canStartNow && action.liveAccount ? (
                    <button
                      type="button"
                      onClick={() => onStartAccount(action.liveAccount!)}
                      aria-label={`${action.liveAccount.launcherUrl ? copy.openAndSayHi : copy.startSayHi} · ${action.accountLabel}`}
                      className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                        action.isDueNow
                          ? "bg-accent text-accent-ink hover:opacity-90"
                          : "border border-border bg-surface text-ink hover:border-accent/60 hover:text-accent"
                      }`}
                    >
                      {action.liveAccount.launcherUrl ? (
                        <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Play className="size-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>{copy.sayHi}</span>
                    </button>
                  ) : null}

                  {action.pingAt.getTime() > now.getTime() ? (
                    <ReminderMenuButton
                      accountLabel={action.accountLabel}
                      eventTitle={`${dict.reminders.eventPingPrefix} ${action.accountLabel}`}
                      startAt={action.pingAt}
                      uidSeed={`say-hi-${action.accountId}`}
                      locale={locale}
                      compact
                      onDownloadedIcs={onDownloadedIcs}
                    />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
