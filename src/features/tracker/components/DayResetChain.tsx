"use client";

import { AlertTriangle, CalendarClock } from "lucide-react";
import type {
  AccountConfig,
  UserPreferences,
} from "@/features/accounts/types";
import { BedtimeControl } from "@/features/tracker/components/BedtimeControl";
import { projectDayResetChain } from "@/features/tracker/engine/day-projection";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatClockHHMM, formatDurationShort } from "@/lib/time/format";

interface DayResetChainProps {
  account: AccountConfig;
  accounts: AccountConfig[];
  preferences: UserPreferences;
  now: Date;
  locale: Locale;
  onSelectAccount: (accountId: string) => void;
  onChangeSleepTime: (sleepTime: string) => void;
}

const SLOT_CARD_STYLES = {
  completed: "border-border bg-surface-elevated/60 opacity-65",
  active: "border-status-active/50 bg-status-active/12",
  "hit-limit": "border-status-limit/50 bg-status-limit/12",
  projected: "border-border bg-surface-elevated",
  "after-sleep": "border-dashed border-border bg-surface/50 opacity-60",
} as const;

/**
 * Displays the full-day reset chain for the currently selected account up to bedtime,
 * with inline account switcher tabs when multiple accounts are tracked.
 */
export function DayResetChain({
  account,
  accounts,
  preferences,
  now,
  locale,
  onSelectAccount,
  onChangeSleepTime,
}: DayResetChainProps) {
  const dict = getDictionary(locale);
  const tChain = dict.dayChain;

  const projection = projectDayResetChain(
    account,
    { ...preferences, sessionBufferMinutes: 0 },
    now,
  );

  const nextSlot =
    projection.slots.find(
      (s) =>
        s.state === "active" ||
        s.state === "hit-limit" ||
        s.state === "projected",
    ) ?? projection.slots[0];

  const slotLabelMap = {
    completed: tChain.slotCompleted,
    active: tChain.slotActive,
    "hit-limit": tChain.slotHitLimit,
    projected: tChain.slotProjected,
    "after-sleep": tChain.slotAfterSleep,
  } as const;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
            <CalendarClock
              className="size-5 shrink-0 text-accent"
              aria-hidden="true"
            />
            <span>{tChain.titlePrefix}</span>
          </h2>

          {accounts.length > 1 ? (
            <div
              role="tablist"
              aria-label={tChain.titlePrefix}
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-muted p-0.5"
            >
              {accounts.map((acc) => {
                const active = acc.id === account.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectAccount(acc.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-accent text-accent-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {acc.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="rounded-full border border-border bg-surface-muted px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-muted">
              {account.label}
            </span>
          )}
        </div>

        <BedtimeControl
          sleepTime={preferences.sleepTime}
          label={tChain.bedtimeLabel}
          infoTitle={tChain.bedtimeInfoTitle}
          infoBody={tChain.bedtimeInfoBody}
          closeLabel={dict.accountModal.close}
          onChangeSleepTime={onChangeSleepTime}
        />
      </div>

      <div className="nr-card flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
          <p>
            <strong className="nr-tabular font-mono text-accent">
              {projection.drift.sessionsBeforeSleep}
            </strong>{" "}
            {tChain.summarySessions}{" "}
            <strong className="nr-tabular font-mono">
              {preferences.sleepTime}
            </strong>
            {" · "}
            {tChain.summaryNextReset}{" "}
            <strong className="nr-tabular font-mono">
              {nextSlot ? formatClockHHMM(nextSlot.resetsAt) : "—"}
            </strong>
          </p>

          {projection.drift.isDrifted ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-status-soon/40 bg-status-soon/12 px-2.5 py-1 text-xs text-status-soon">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              {tChain.driftPrefix} +
              {formatDurationShort(projection.drift.driftMinutes, locale)}{" "}
              {tChain.driftMiddle}
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {projection.slots.map((slot) => (
            <div
              key={`${slot.index}-${slot.startedAt.getTime()}`}
              className={`flex flex-col gap-1 rounded-lg border p-3.5 ${SLOT_CARD_STYLES[slot.state]}`}
            >
              <span className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                #{slot.index} · {slotLabelMap[slot.state]}
              </span>
              <div className="nr-tabular font-mono text-base font-bold text-ink">
                {formatClockHHMM(slot.startedAt)} → {formatClockHHMM(slot.resetsAt)}
              </div>
              <p className="text-xs text-ink-muted">
                {slot.state === "after-sleep"
                  ? tChain.pastSleepNote
                  : `${tChain.resetsAtPrefix} ${formatClockHHMM(slot.resetsAt)}`}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
