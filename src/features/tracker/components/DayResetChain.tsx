"use client";

import {
  ArrowUp,
  CalendarClock,
  Globe,
  History,
  Layers,
  Ticket,
} from "lucide-react";
import type {
  AccountConfig,
  GlobalResetEvent,
  ResetImpactScope,
  UserPreferences,
} from "@/features/accounts/types";
import { BedtimeControl } from "@/features/tracker/components/BedtimeControl";
import { projectDayResetChain } from "@/features/tracker/engine/day-projection";
import { getTodaySpecialResetMarkers } from "@/features/tracker/engine/effective-reset";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatClockHHMM, formatDurationShort, formatWeekdayClock } from "@/lib/time/format";

interface DayResetChainProps {
  account: AccountConfig;
  accounts: AccountConfig[];
  globalResets: readonly GlobalResetEvent[] | undefined;
  preferences: UserPreferences;
  now: Date;
  locale: Locale;
  onSelectAccount: (accountId: string) => void;
  onChangeSleepTime: (sleepTime: string) => void;
  onManageGlobalResets?: () => void;
  onManageBonusResets?: () => void;
  onJumpToAccounts?: () => void;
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
  globalResets,
  preferences,
  now,
  locale,
  onSelectAccount,
  onChangeSleepTime,
  onManageGlobalResets,
  onManageBonusResets,
  onJumpToAccounts,
}: DayResetChainProps) {
  const dict = getDictionary(locale);
  const tChain = dict.dayChain;
  const tSpec = dict.specialResets;

  const projection = projectDayResetChain(
    account,
    { ...preferences, sessionBufferMinutes: 0 },
    now,
    globalResets,
  );
  const todayMarkers = getTodaySpecialResetMarkers(account, globalResets, now);
  const formatScopeTag = (scope: ResetImpactScope) =>
    scope === "both"
      ? tSpec.scopeBoth
      : scope === "short"
        ? tSpec.scopeShort
        : tSpec.scopeWeekly;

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
    <section
      id="today-schedule"
      aria-labelledby="today-schedule-heading"
      className="flex scroll-mt-4 flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
          <h2
            id="today-schedule-heading"
            tabIndex={-1}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-ink focus:outline-none sm:text-xl"
          >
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
              className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-surface-muted p-0.5"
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
                    className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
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

        <div className="flex items-center gap-2">
          <BedtimeControl
            sleepTime={preferences.sleepTime}
            label={tChain.bedtimeLabel}
            infoTitle={tChain.bedtimeInfoTitle}
            infoBody={tChain.bedtimeInfoBody}
            closeLabel={dict.accountModal.close}
            onChangeSleepTime={onChangeSleepTime}
          />

          {accounts.length >= 2 && onJumpToAccounts ? (
            <a
              href="#accounts-section"
              onClick={(e) => {
                e.preventDefault();
                onJumpToAccounts();
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface-elevated px-2.5 text-xs font-semibold text-ink-muted transition-colors hover:border-border-strong hover:text-ink"
            >
              <ArrowUp className="size-3.5" aria-hidden="true" />
              <span>{dict.accountsSection.backToAccounts}</span>
            </a>
          ) : null}
        </div>
      </div>

      <div className="nr-card flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
          {projection.weeklyBlock ? (
            <p className="font-semibold text-status-limit">
              {dict.accountsSection.weeklyLimit} · {projection.weeklyBlock.unlockAt
                ? formatWeekdayClock(projection.weeklyBlock.unlockAt, locale)
                : dict.relay.unknownUnlock}
            </p>
          ) : <p>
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
          </p>}

          {projection.drift.isDrifted && projection.drift.previousResetAt ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs text-ink-muted">
              <History className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span>
                {tChain.driftPrefix}{" "}
                <strong className="nr-tabular font-mono font-semibold text-ink">
                  {formatDurationShort(projection.drift.driftMinutes, locale)}
                </strong>{" "}
                {tChain.driftMiddle}{" "}
                <strong className="nr-tabular font-mono font-semibold text-ink">
                  {formatClockHHMM(projection.drift.previousResetAt)}
                </strong>
              </span>
            </span>
          ) : null}
        </div>

        {todayMarkers.length > 0 ? (() => {
          const globalMarkers = todayMarkers.filter((m) => m.source === "global");
          const bonusMarkers = todayMarkers.filter((m) => m.source !== "global");
          const primaryGlobal =
            globalMarkers.find((m) => !m.isPast) ?? globalMarkers[0] ?? null;
          const extraGlobalCount = Math.max(0, globalMarkers.length - 1);
          const primaryBonus =
            bonusMarkers.find((m) => !m.isPast) ?? bonusMarkers[0] ?? null;
          const extraBonusCount = Math.max(0, bonusMarkers.length - 1);
          const PrimaryBonusIcon =
            primaryBonus?.source === "banked" ? Layers : Ticket;

          return (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/8 px-3 py-2 text-xs">
              <span className="font-mono text-[11px] font-semibold tracking-wider text-accent uppercase">
                {tSpec.todayMarkersTitle}:
              </span>

              {primaryGlobal ? (
                <>
                  <button
                    type="button"
                    onClick={onManageGlobalResets}
                    className={`inline-flex h-6 max-w-full cursor-pointer items-center gap-1 rounded-full border px-2.5 font-mono text-[11px] font-semibold whitespace-nowrap transition-colors hover:border-accent ${
                      primaryGlobal.isPast
                        ? "border-border bg-surface-muted text-ink-muted line-through opacity-70"
                        : "border-accent/40 bg-surface-elevated text-ink"
                    }`}
                  >
                    <Globe
                      className="size-3 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                    <span className="nr-tabular shrink-0">
                      {formatClockHHMM(primaryGlobal.at)}
                    </span>
                    <span className="shrink-0">· {tSpec.sourceGlobal}</span>
                    <span className="shrink-0 text-ink-muted">
                      ({formatScopeTag(primaryGlobal.scope)})
                    </span>
                  </button>
                  {extraGlobalCount > 0 ? (
                    <button
                      type="button"
                      onClick={onManageGlobalResets}
                      aria-label={`${tSpec.globalModalTitle} (+${extraGlobalCount})`}
                      className="nr-tabular inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-accent/35 bg-surface-elevated px-2 font-mono text-[11px] font-semibold whitespace-nowrap text-accent transition-colors hover:bg-accent/12"
                    >
                      <Globe className="size-3 shrink-0" aria-hidden="true" />
                      <span>+{extraGlobalCount}</span>
                    </button>
                  ) : null}
                </>
              ) : null}

              {primaryBonus ? (
                <>
                  <button
                    type="button"
                    onClick={onManageBonusResets}
                    className={`inline-flex h-6 max-w-full cursor-pointer items-center gap-1 rounded-full border px-2.5 font-mono text-[11px] font-semibold whitespace-nowrap transition-colors hover:border-accent ${
                      primaryBonus.isPast
                        ? "border-border bg-surface-muted text-ink-muted line-through opacity-70"
                        : "border-status-soon/45 bg-surface-elevated text-ink"
                    }`}
                  >
                    <PrimaryBonusIcon
                      className="size-3 shrink-0 text-status-soon"
                      aria-hidden="true"
                    />
                    <span className="nr-tabular shrink-0">
                      {formatClockHHMM(primaryBonus.at)}
                    </span>
                    <span className="shrink-0">
                      ·{" "}
                      {primaryBonus.source === "banked"
                        ? tSpec.sourceBanked
                        : tSpec.sourceVoucher}
                    </span>
                    <span className="shrink-0 text-ink-muted">
                      ({formatScopeTag(primaryBonus.scope)})
                    </span>
                  </button>
                  {extraBonusCount > 0 ? (
                    <button
                      type="button"
                      onClick={onManageBonusResets}
                      aria-label={`${tSpec.bonusModalTitle} (+${extraBonusCount})`}
                      className="nr-tabular inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-status-soon/40 bg-surface-elevated px-2 font-mono text-[11px] font-semibold whitespace-nowrap text-ink transition-colors hover:border-accent/55"
                    >
                      <PrimaryBonusIcon
                        className="size-3 shrink-0 text-status-soon"
                        aria-hidden="true"
                      />
                      <span>+{extraBonusCount}</span>
                    </button>
                  ) : null}
                </>
              ) : null}
            </div>
          );
        })() : null}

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
