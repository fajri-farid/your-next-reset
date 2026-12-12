"use client";

import { ArrowDown, CalendarClock } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type {
  AccountConfig,
  GlobalResetEvent,
} from "@/features/accounts/types";
import { AccountCardActions } from "@/features/tracker/components/AccountCardActions";
import { AccountSpecialResetPills } from "@/features/tracker/components/AccountSpecialResetPills";
import {
  getActiveAccountBonusResets,
  getApplicableGlobalResets,
  resolveEffectiveWindowReset,
  type EffectiveResetSource,
} from "@/features/tracker/engine/effective-reset";
import {
  deriveShortWindowStatus,
  deriveWeeklyWindowStatus,
} from "@/features/tracker/engine/window-calc";
import { getDictionary, type Locale } from "@/lib/i18n";
import {
  formatClockHHMM,
  formatCountdown,
  formatDurationShort,
  formatWeekdayClock,
} from "@/lib/time/format";

interface AccountCardProps {
  account: AccountConfig;
  globalResets: readonly GlobalResetEvent[] | undefined;
  now: Date;
  locale: Locale;
  isSelected: boolean;
  hasMultipleAccounts: boolean;
  onSelect: () => void;
  onJumpToSchedule: () => void;
  onOpenAndStart: () => void;
  onHitLimit: () => void;
  onMarkFresh: () => void;
  onSetTime: () => void;
  onManageBonusResets: () => void;
  onManageGlobalResets: () => void;
  onDownloadedIcs: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Account telemetry card displaying live short/weekly countdowns, status badge,
 * action bar, and an explicit schedule-selection affordance when multiple accounts exist.
 */
export function AccountCard({
  account,
  globalResets,
  now,
  locale,
  isSelected,
  hasMultipleAccounts,
  onSelect,
  onJumpToSchedule,
  onOpenAndStart,
  onHitLimit,
  onMarkFresh,
  onSetTime,
  onManageBonusResets,
  onManageGlobalResets,
  onDownloadedIcs,
  onEdit,
  onDelete,
}: AccountCardProps) {
  const dict = getDictionary(locale);
  const tAcc = dict.accountsSection;
  const tSpec = dict.specialResets;

  const shortDerived = deriveShortWindowStatus(
    account.state.short,
    account.shortRule,
    now,
  );
  const weeklyDerived = deriveWeeklyWindowStatus(
    account.state.weekly,
    account.weeklyRule,
    now,
  );

  const effectiveShort = resolveEffectiveWindowReset({
    window: "short",
    normalResetsAt: shortDerived.resetsAt,
    account,
    globalResets,
    now,
  });
  const effectiveWeekly = resolveEffectiveWindowReset({
    window: "weekly",
    normalResetsAt: weeklyDerived.resetsAt,
    account,
    globalResets,
    now,
  });
  const activeBonuses = getActiveAccountBonusResets(account, now);
  const applicableGlobals = getApplicableGlobalResets(account, globalResets, now);

  const getSourceLabel = (source: EffectiveResetSource) => {
    if (source === "global") return tSpec.sourceGlobal;
    if (source === "banked") return tSpec.sourceBanked;
    if (source === "voucher") return tSpec.sourceVoucher;
    return "";
  };

  const isReady = shortDerived.status === "READY";
  const isLimit = shortDerived.status === "HIT_LIMIT";
  const isSoon = shortDerived.status === "RESET_SOON";

  const providerName = PROVIDER_PRESETS[account.provider].displayName;
  const hoursLabel = `${Math.round((account.shortRule.durationMinutes / 60) * 10) / 10}h`;

  const cardHighlight = isSelected
    ? "border-accent ring-2 ring-accent/35"
    : isLimit
      ? "border-status-limit/45 hover:border-accent/55"
      : isSoon
        ? "border-status-soon/45 hover:border-accent/55"
        : "border-border hover:border-accent/55";

  return (
    <article
      onClick={onSelect}
      aria-current={isSelected ? "true" : undefined}
      className={`nr-card relative flex cursor-pointer flex-col gap-3.5 overflow-visible p-4 transition-all sm:p-5 ${cardHighlight}`}
    >
      {isSelected ? (
        <span
          className="absolute inset-x-0 top-0 h-1 rounded-t-xl bg-accent"
          aria-hidden="true"
        />
      ) : null}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-lg font-bold tracking-tight text-ink">
            {account.label}
          </h3>
          <p className="mt-0.5 font-mono text-xs text-ink-muted">
            {providerName} · {hoursLabel}
          </p>
        </div>

        <StatusBadge
          status={shortDerived.status}
          label={dict.status[shortDerived.status]}
        />
      </div>

      <div className="rounded-lg border border-border bg-surface-muted px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="nr-tabular font-mono text-3xl font-bold tracking-tight text-ink">
            {isReady
              ? "READY"
              : formatCountdown(
                  effectiveShort.isEarlierThanNormal
                    ? effectiveShort.remainingMs
                    : shortDerived.remainingMs,
                )}
          </div>
          {!isReady && effectiveShort.isEarlierThanNormal ? (
            <span className="inline-flex h-6 items-center rounded-full border border-accent/45 bg-accent/12 px-2.5 font-mono text-[11px] font-semibold whitespace-nowrap text-accent">
              {getSourceLabel(effectiveShort.source)}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-ink-muted">
          {isReady
            ? tAcc.waitingFirstMessage
            : effectiveShort.isEarlierThanNormal && effectiveShort.resetsAt
              ? `${getSourceLabel(effectiveShort.source)}${
                  effectiveShort.isExpiryDeadline ? ` ${tSpec.expiresPrefix.toLowerCase()}` : ""
                } · ${formatClockHHMM(effectiveShort.resetsAt)} (${tSpec.normalPrefix} ${
                  shortDerived.resetsAt
                    ? formatClockHHMM(shortDerived.resetsAt)
                    : "—"
                })`
              : `${isLimit ? tAcc.unlocksAt : tAcc.resetsAt} ${
                  shortDerived.resetsAt
                    ? formatClockHHMM(shortDerived.resetsAt)
                    : "—"
                }`}
        </p>
      </div>

      <AccountSpecialResetPills
        activeBonuses={activeBonuses}
        applicableGlobals={applicableGlobals}
        now={now}
        locale={locale}
        onManageBonusResets={onManageBonusResets}
        onManageGlobalResets={onManageGlobalResets}
      />

      {weeklyDerived.enabled ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span>{tAcc.weeklyHorizon}</span>
              {effectiveWeekly.source !== "normal" && effectiveWeekly.resetsAt ? (
                <span className="inline-flex h-5 items-center rounded-full border border-accent/40 bg-accent/10 px-2 font-mono text-[10px] font-semibold whitespace-nowrap text-accent">
                  {getSourceLabel(effectiveWeekly.source)}
                </span>
              ) : null}
            </span>
            <span className="nr-tabular font-mono whitespace-nowrap">
              {effectiveWeekly.resetsAt
                ? `${formatWeekdayClock(effectiveWeekly.resetsAt, locale)} · ${formatDurationShort(
                    Math.ceil(effectiveWeekly.remainingMs / 60000),
                    locale,
                  )}`
                : tAcc.weeklyReady}
            </span>
          </div>
          {effectiveWeekly.isEarlierThanNormal && effectiveWeekly.normalResetsAt ? (
            <p className="text-[11px] text-accent">
              {effectiveWeekly.isExpiryDeadline
                ? tSpec.expiresBeforeNormal
                : tSpec.earlierThanNormal}{" "}
              ({tSpec.normalPrefix}:{" "}
              {formatWeekdayClock(effectiveWeekly.normalResetsAt, locale)})
            </p>
          ) : null}
          <div
            className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300"
              style={{ width: `${weeklyDerived.progressPct}%` }}
            />
          </div>
        </div>
      ) : null}

      <AccountCardActions
        accountId={account.id}
        accountLabel={account.label}
        hasLauncherUrl={Boolean(account.launcherUrl)}
        isReady={isReady}
        isLimit={isLimit}
        resetsAt={
          effectiveShort.isEarlierThanNormal
            ? effectiveShort.resetsAt
            : shortDerived.resetsAt
        }
        locale={locale}
        dict={tAcc}
        onOpenAndStart={onOpenAndStart}
        onHitLimit={onHitLimit}
        onMarkFresh={onMarkFresh}
        onSetTime={onSetTime}
        hasActiveBonusResets={activeBonuses.length > 0}
        onManageBonusResets={onManageBonusResets}
        onDownloadedIcs={onDownloadedIcs}
        onEdit={onEdit}
        onDelete={onDelete}
      />

      <button
        type="button"
        aria-pressed={isSelected}
        onClick={(e) => {
          e.stopPropagation();
          onJumpToSchedule();
        }}
        className={`-mx-4 -mb-4 mt-1 flex items-center justify-between rounded-b-xl border-t px-4 py-2.5 text-left text-xs font-semibold transition-colors sm:-mx-5 sm:-mb-5 sm:px-5 ${
          hasMultipleAccounts ? "" : "md:hidden"
        } ${
          isSelected
            ? "border-accent/25 bg-accent/10 text-accent hover:bg-accent/15"
            : "border-border bg-surface-muted/50 text-ink-muted hover:bg-surface-muted hover:text-ink"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
          {isSelected ? tAcc.showingSchedule : tAcc.viewSchedule}
        </span>
        <ArrowDown className="size-3.5 shrink-0" aria-hidden="true" />
      </button>
    </article>
  );
}
