"use client";

import type { CSSProperties } from "react";
import {
  ArrowLeftRight,
  Flame,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type {
  AccountConfig,
  DerivedWindowStatus,
  GlobalResetEvent,
} from "@/features/accounts/types";
import { QuotaChipButton } from "@/features/tracker/components/QuotaChipButton";
import {
  getActiveAccountBonusResets,
} from "@/features/tracker/engine/effective-reset";
import {
  formatQuotaAge,
  type QuotaTone,
} from "@/features/tracker/engine/quota-remaining";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import { getDictionary, type Locale } from "@/lib/i18n";
import {
  formatClockHHMM,
  formatCountdown,
  formatWeekdayClock,
} from "@/lib/time/format";

interface PocketAccountCardProps {
  account: AccountConfig;
  globalResets: readonly GlobalResetEvent[] | undefined;
  now: Date;
  locale: Locale;
  isRelayNextUp?: boolean;
  onOpenAndStart: () => void;
  onHitLimit: () => void;
  onMarkFresh: () => void;
  onSetTime: () => void;
  onUpdateQuota: (scope: "short" | "weekly", remainingPct: number | null) => void;
}

const QUOTA_BAR_COLOR: Record<QuotaTone, string> = {
  healthy: "var(--nr-ready)",
  low: "var(--nr-soon)",
  critical: "var(--nr-limit)",
};

const QUOTA_PILL_TONE: Record<QuotaTone, string> = {
  healthy: "border-status-ready/40 bg-status-ready/12 text-status-ready",
  low: "border-status-soon/45 bg-status-soon/14 text-status-soon",
  critical: "border-status-limit/45 bg-status-limit/14 text-status-limit",
};

const STATUS_STRIPE: Record<DerivedWindowStatus, string> = {
  READY: "bg-status-ready",
  ACTIVE: "bg-status-active",
  RESET_SOON: "bg-status-soon",
  HIT_LIMIT: "bg-status-limit",
};

const STATUS_PROGRESS_COLOR: Record<DerivedWindowStatus, string> = {
  READY: "var(--nr-ready)",
  ACTIVE: "var(--nr-active)",
  RESET_SOON: "var(--nr-soon)",
  HIT_LIMIT: "var(--nr-limit)",
};

/**
 * Mobile-first telemetry card for `/pocket` with clear status accenting,
 * high-contrast countdown well, native `<progress>` bar, and 44px thumb controls.
 */
export function PocketAccountCard({
  account,
  globalResets,
  now,
  locale,
  isRelayNextUp = false,
  onOpenAndStart,
  onHitLimit,
  onMarkFresh,
  onSetTime,
  onUpdateQuota,
}: PocketAccountCardProps) {
  const dict = getDictionary(locale);
  const tAcc = dict.accountsSection;
  const tSpec = dict.specialResets;
  const tQ = dict.quota;

  const {
    status, shortDerived, effectiveShort, effectiveWeekly, shortQuota, weeklyQuota,
    weeklyBlocked, effectiveUnlockAt, weeklyDerived,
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

  const getEffectiveSourceLabel = (source: typeof effectiveShort.source) =>
    source === "global"
      ? tSpec.sourceGlobal
      : source === "banked"
        ? tSpec.sourceBanked
        : tSpec.sourceVoucher;
  const effectiveSourceLabel = getEffectiveSourceLabel(effectiveShort.source);
  const displayWeeklyResetsAt =
    effectiveWeekly.resetsAt ?? weeklyDerived.resetsAt;

  const blockedCountdown = weeklyBlocked && effectiveUnlockAt
    ? formatCountdown(+effectiveUnlockAt - +now)
    : "—";
  const isReady = status === "READY";
  const isLimit = status === "HIT_LIMIT";
  const isSoon = status === "RESET_SOON";
  const providerName = PROVIDER_PRESETS[account.provider].displayName;
  const hoursLabel = `${Math.round((account.shortRule.durationMinutes / 60) * 10) / 10}${locale === "id" ? "j" : "h"}`;

  const displayRemainingMs = effectiveShort.isEarlierThanNormal
    ? effectiveShort.remainingMs
    : shortDerived.remainingMs;

  const totalWindowMs = Math.max(1, account.shortRule.durationMinutes * 60_000);
  const elapsedPercent = Math.min(
    100,
    Math.max(
      0,
      Math.round(((totalWindowMs - displayRemainingMs) / totalWindowMs) * 100),
    ),
  );

  const cardBorderTone = isLimit
    ? "border-status-limit/45"
    : isSoon
      ? "border-status-soon/45"
      : "border-border";

  const progressStyle = {
    "--pocket-progress-fill": STATUS_PROGRESS_COLOR[status],
  } as CSSProperties;

  return (
    <article
      className={`nr-card relative flex flex-col gap-3 overflow-hidden py-3.5 pl-4 pr-3.5 ${cardBorderTone}`}
    >
      <span
        className={`absolute inset-y-0 left-0 w-1 ${STATUS_STRIPE[status]}`}
        aria-hidden="true"
      />

      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="font-display text-base font-bold leading-snug text-balance break-words text-ink">
              {account.label}
            </h2>
            {isRelayNextUp ? (
              <span className="inline-flex h-5 items-center gap-1 rounded-full border border-status-ready/45 bg-status-ready/14 px-2 font-mono text-[10px] font-bold whitespace-nowrap text-status-ready">
                <ArrowLeftRight className="size-2.5 shrink-0" aria-hidden="true" />
                <span>{dict.relay.nextUpBadge}</span>
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-ink-muted">
            <span>
              {providerName} · {hoursLabel}
            </span>
            {activeBonusCount > 0 ? (
              <span className="inline-flex items-center rounded-full border border-status-soon/45 bg-status-soon/12 px-1.5 py-0.5 text-[10px] font-semibold leading-none whitespace-nowrap text-ink">
                {bonusBadgeText}
              </span>
            ) : null}
          </div>
        </div>

        <div className="shrink-0 pt-0.5">
          <StatusBadge
            status={status}
            label={dict.status[status]}
          />
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-surface-muted/75 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <p className="nr-tabular font-mono text-3xl font-bold leading-none tracking-tight text-ink">
            {weeklyBlocked ? blockedCountdown : isReady ? dict.status.READY : formatCountdown(displayRemainingMs)}
          </p>

          <QuotaChipButton
            account={account}
            shortQuota={shortQuota}
            weeklyQuota={weeklyQuota}
            locale={locale}
            compact
            onUpdateQuota={onUpdateQuota}
          />
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-xs text-ink-muted">
          {weeklyBlocked ? <span>{tAcc.weeklyLimit}</span> : !isReady && effectiveShort.isEarlierThanNormal && effectiveShort.resetsAt ? (
            <span className="font-semibold text-status-soon">
              {effectiveSourceLabel} {formatClockHHMM(effectiveShort.resetsAt)}
            </span>
          ) : !isReady && shortDerived.resetsAt ? (
            <span>
              {isLimit ? tAcc.unlocksAt : tAcc.resetsAt}{" "}
              <strong className="font-semibold text-ink">
                {formatClockHHMM(shortDerived.resetsAt)}
              </strong>
            </span>
          ) : (
            <span className="font-sans leading-snug text-pretty">
              {tAcc.waitingFirstMessage}
            </span>
          )}
          {shortQuota && !shortQuota.inferredFromHitLimit ? (
            <span className={`text-[10px] ${shortQuota.isStale ? "opacity-75" : ""}`}>
              {formatQuotaAge(shortQuota.ageMinutes, locale)}
            </span>
          ) : null}
        </div>

        {shortQuota ? (
          <progress
            className="nr-quota-bar mt-2.5"
            max={100}
            value={shortQuota.remainingPct}
            style={
              {
                "--quota-bar-fill": QUOTA_BAR_COLOR[shortQuota.tone],
              } as CSSProperties
            }
            aria-label={`${account.label} ${hoursLabel} ${tQ.progressAriaSuffix}: ${shortQuota.remainingPct}%`}
          />
        ) : !isReady ? (
          <progress
            className="nr-pocket-progress mt-2.5"
            max={100}
            value={elapsedPercent}
            style={progressStyle}
            aria-label={`${account.label} ${dict.pocket.progressAriaSuffix}`}
          />
        ) : null}

        {displayWeeklyResetsAt || weeklyQuota ? (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/65 pt-2 font-mono text-[11px] text-ink-muted">
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span>{tAcc.weeklyHorizon}</span>
              {weeklyQuota ? (
                <span
                  className={`nr-tabular inline-flex h-4 items-center rounded-full border px-1.5 font-mono text-[10px] font-semibold whitespace-nowrap ${QUOTA_PILL_TONE[weeklyQuota.tone]}`}
                >
                  {weeklyQuota.remainingPct}% {tQ.leftSuffix}
                </span>
              ) : null}
              {effectiveWeekly.source !== "normal" && effectiveWeekly.resetsAt ? (
                <span className="inline-flex h-4 items-center rounded-full border border-accent/40 bg-accent/10 px-1.5 font-mono text-[10px] font-semibold whitespace-nowrap text-accent">
                  {getEffectiveSourceLabel(effectiveWeekly.source)}
                </span>
              ) : null}
            </span>
            {displayWeeklyResetsAt ? (
              <span className="font-semibold text-ink">
                {formatWeekdayClock(displayWeeklyResetsAt, locale)}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        {weeklyBlocked ? null : isReady ? (
          <button
            type="button"
            onClick={onOpenAndStart}
            aria-label={`${tAcc.startNow} · ${account.label}`}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 motion-safe:active:scale-[0.98]"
          >
            <Play className="size-4 shrink-0" aria-hidden="true" />
            <span>{tAcc.startNow}</span>
          </button>
        ) : isLimit ? (
          <button
            type="button"
            onClick={onMarkFresh}
            aria-label={`${tAcc.readyAgain} · ${account.label}`}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-status-ready/45 bg-status-ready/14 px-4 py-2 text-sm font-semibold text-status-ready transition-colors hover:bg-status-ready/22 motion-safe:active:scale-[0.98]"
          >
            <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
            <span>{tAcc.readyAgain}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onHitLimit}
            aria-label={`${tAcc.hitLimit} · ${account.label}`}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-status-limit/45 bg-status-limit/14 px-4 py-2 text-sm font-semibold text-status-limit transition-colors hover:bg-status-limit/22 motion-safe:active:scale-[0.98]"
          >
            <Flame className="size-4 shrink-0" aria-hidden="true" />
            <span>{tAcc.hitLimit}</span>
          </button>
        )}

        {!isReady && !isLimit ? (
          <button
            type="button"
            onClick={onMarkFresh}
            aria-label={`${tAcc.resetTimer} · ${account.label}`}
            title={tAcc.resetTimer}
            className="grid min-h-11 min-w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-border bg-surface-elevated text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink motion-safe:active:scale-[0.96]"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </button>
        ) : null}

        <button
          type="button"
          onClick={onSetTime}
          aria-label={`${tAcc.setTime} · ${account.label}`}
          title={tAcc.setTime}
          className="grid min-h-11 min-w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-border bg-surface-elevated text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink motion-safe:active:scale-[0.96]"
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
