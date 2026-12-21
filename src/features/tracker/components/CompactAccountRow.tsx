"use client";

import {
  ArrowDown,
  ArrowLeftRight,
  Flame,
  Pencil,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Ticket,
  Trash2,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type {
  AccountConfig,
  GlobalResetEvent,
} from "@/features/accounts/types";
import { QuotaChipButton } from "@/features/tracker/components/QuotaChipButton";
import { WeeklyQuotaPaceLine } from "@/features/tracker/components/WeeklyQuotaPaceLine";
import {
  getActiveAccountBonusResets,
} from "@/features/tracker/engine/effective-reset";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatClockHHMM, formatCountdown, formatWeekdayClock } from "@/lib/time/format";

interface CompactAccountRowProps {
  account: AccountConfig;
  globalResets: readonly GlobalResetEvent[] | undefined;
  now: Date;
  locale: Locale;
  isSelected: boolean;
  isRelayNextUp?: boolean;
  onSelect: () => void;
  onJumpToSchedule: () => void;
  onOpenAndStart: () => void;
  onHitLimit: () => void;
  onMarkFresh: () => void;
  onSetTime: () => void;
  onUpdateQuota: (scope: "short" | "weekly", remainingPct: number | null) => void;
  onManageBonusResets: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * High-density telemetry row for scanning many accounts on a single screen without
 * sacrificing live countdown clarity or 1-tap schedule navigation.
 */
export function CompactAccountRow({
  account,
  globalResets,
  now,
  locale,
  isSelected,
  isRelayNextUp = false,
  onSelect,
  onJumpToSchedule,
  onOpenAndStart,
  onHitLimit,
  onMarkFresh,
  onSetTime,
  onUpdateQuota,
  onManageBonusResets,
  onEdit,
  onDelete,
}: CompactAccountRowProps) {
  const dict = getDictionary(locale);
  const tAcc = dict.accountsSection;
  const tSpec = dict.specialResets;
  const {
    status, shortDerived, effectiveShort, shortQuota, weeklyQuota,
    weeklyBlocked, effectiveUnlockAt, weeklyQuotaPace,
  } = deriveAccountAvailability(account, globalResets, now);
  const activeBonuses = getActiveAccountBonusResets(account, now);
  const activeBonusCount = activeBonuses.length;
  const allActiveBanked =
    activeBonusCount > 0 && activeBonuses.every((b) => b.kind === "banked");
  const allActiveVoucher =
    activeBonusCount > 0 && activeBonuses.every((b) => b.kind === "voucher");
  const bonusBadgeText = allActiveBanked
    ? `${activeBonusCount} ${tSpec.kindBanked}`
    : allActiveVoucher
      ? `${activeBonusCount} ${tSpec.kindVoucher}`
      : `${activeBonusCount} ${tSpec.bonusButton}`;
  const effectiveSourceLabel =
    effectiveShort.source === "global"
      ? tSpec.sourceGlobal
      : effectiveShort.source === "banked"
        ? tSpec.sourceBanked
        : tSpec.sourceVoucher;

  const blockedCountdown = weeklyBlocked && effectiveUnlockAt
    ? formatCountdown(+effectiveUnlockAt - +now)
    : "—";
  const isReady = status === "READY";
  const isLimit = status === "HIT_LIMIT";
  const providerName = PROVIDER_PRESETS[account.provider].displayName;
  const hoursLabel = `${Math.round((account.shortRule.durationMinutes / 60) * 10) / 10}${locale === "id" ? "j" : "h"}`;

  return (
    <article
      onClick={onSelect}
      aria-current={isSelected ? "true" : undefined}
      className={`nr-card relative flex cursor-pointer flex-col gap-3 overflow-hidden px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between ${
        isSelected
          ? "border-accent ring-1 ring-accent/35"
          : "border-border hover:border-accent/55"
      }`}
    >
      {isSelected ? (
        <span
          className="absolute inset-y-0 left-0 w-1 bg-accent"
          aria-hidden="true"
        />
      ) : null}

      <div className="flex min-w-0 items-center justify-between gap-3 sm:flex-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-display text-sm font-bold text-ink">
              {account.label}
            </h3>
            <StatusBadge
              status={status}
              label={dict.status[status]}
            />
            {isRelayNextUp ? (
              <span className="inline-flex h-5 items-center gap-1 rounded-full border border-status-ready/45 bg-status-ready/14 px-2 font-mono text-[10px] font-bold whitespace-nowrap text-status-ready">
                <ArrowLeftRight className="size-2.5 shrink-0" aria-hidden="true" />
                <span>{dict.relay.nextUpBadge}</span>
              </span>
            ) : null}
            <QuotaChipButton
              account={account}
              shortQuota={shortQuota}
              weeklyQuota={weeklyQuota}
              locale={locale}
              compact
              onUpdateQuota={onUpdateQuota}
            />
            {activeBonusCount > 0 ? (
              <span className="inline-flex h-5 items-center rounded-full border border-status-soon/45 bg-status-soon/12 px-2 font-mono text-[10px] font-semibold whitespace-nowrap text-ink">
                {bonusBadgeText}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
            {providerName} · {hoursLabel}
            {weeklyBlocked ? " · " + tAcc.weeklyLimit + (effectiveUnlockAt ? " · " + formatWeekdayClock(effectiveUnlockAt, locale) : "") : !isReady && effectiveShort.isEarlierThanNormal && effectiveShort.resetsAt
              ? ` · ${effectiveSourceLabel} ${formatClockHHMM(effectiveShort.resetsAt)}`
              : !isReady && shortDerived.resetsAt
                ? ` · ${isLimit ? tAcc.unlocksAt : tAcc.resetsAt} ${formatClockHHMM(shortDerived.resetsAt)}`
                : ""}
          </p>
          <WeeklyQuotaPaceLine pace={weeklyQuotaPace} locale={locale} />
        </div>

        <div className="nr-tabular shrink-0 font-mono text-lg font-bold tracking-tight text-ink">
          {weeklyBlocked ? blockedCountdown : isReady
            ? "READY"
            : formatCountdown(
                effectiveShort.isEarlierThanNormal
                  ? effectiveShort.remainingMs
                  : shortDerived.remainingMs,
              )}
        </div>
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border/70 pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5">
          {weeklyBlocked ? null : isReady ? (
            <button
              type="button"
              onClick={onOpenAndStart}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
            >
              <Play className="size-3" aria-hidden="true" />
              <span>{tAcc.startNow}</span>
            </button>
          ) : isLimit ? (
            <button
              type="button"
              onClick={onMarkFresh}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-status-ready/45 bg-status-ready/12 px-2.5 text-xs font-semibold text-status-ready transition-colors hover:bg-status-ready/20"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>{tAcc.readyAgain}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onHitLimit}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-status-limit/45 bg-status-limit/12 px-2.5 text-xs font-semibold text-status-limit transition-colors hover:bg-status-limit/20"
            >
              <Flame className="size-3" aria-hidden="true" />
              <span>{tAcc.hitLimit}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSetTime}
            aria-label={`${tAcc.setTime} ${account.label}`}
            title={tAcc.setTime}
            className="grid size-8 cursor-pointer place-items-center rounded-lg border border-border bg-surface-elevated text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onJumpToSchedule}
            aria-label={`${tAcc.jumpToSchedule} · ${account.label}`}
            title={tAcc.jumpToSchedule}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border bg-surface-elevated px-2 text-xs font-semibold text-ink-muted transition-colors hover:border-accent/60 hover:text-accent"
          >
            <ArrowDown className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onManageBonusResets}
            aria-label={`${tSpec.bonusButton} ${account.label}`}
            title={tSpec.bonusButton}
            className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-accent"
          >
            <Ticket className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            aria-label={`${tAcc.editAccount} ${account.label}`}
            title={tAcc.editAccount}
            className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`${tAcc.deleteAccount} ${account.label}`}
            title={tAcc.deleteAccount}
            className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-muted transition-colors hover:bg-status-limit/12 hover:text-status-limit"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
