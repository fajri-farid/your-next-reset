"use client";

import { ArrowLeftRight, Clock, ExternalLink, Play, Zap } from "lucide-react";
import type { AccountConfig } from "@/features/accounts/types";
import type { RelaySignal } from "@/features/tracker/engine/relay-signal";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatWeekdayClock } from "@/lib/time/format";

interface RelaySignalStripProps {
  signal: RelaySignal | null;
  locale: Locale;
  selectedAccountId?: string | null;
  compact?: boolean;
  onStartAccount: (account: AccountConfig) => void;
  onSelectAccount?: (accountId: string) => void;
}

/**
 * Compact 1-row multi-account relay signal strip surfaced when `>= 2` accounts exist.
 * Highlights urgent low-quota / hit-limit handoffs, best available headroom, or the
 * earliest cooldown unlock across all tracked accounts.
 */
export function RelaySignalStrip({
  signal,
  locale,
  selectedAccountId,
  compact = false,
  onStartAccount,
  onSelectAccount,
}: RelaySignalStripProps) {
  if (!signal) return null;

  const dict = getDictionary(locale);
  const tRelay = dict.relay;
  const tAcc = dict.accountsSection;
  const tQ = dict.quota;

  const { kind, recommended, constrainedAccount } = signal;
  const recAccount = recommended.account;
  const recHours =
    Math.round((recAccount.shortRule.durationMinutes / 60) * 10) / 10;
  const recShortUnit = `${recHours}${locale === "id" ? "j" : "h"}`;
  const recWeeklyUnit = `${recAccount.weeklyRule.durationDays}${locale === "id" ? "h" : "d"}`;

  const recMeta =
    recommended.status === "READY"
      ? dict.status.READY
      : recommended.shortQuota
        ? `${recommended.shortQuota.remainingPct}% ${tQ.leftSuffix} (${recShortUnit})`
        : recommended.weeklyQuota
          ? `${recommended.weeklyQuota.remainingPct}% ${tQ.leftSuffix} (${recWeeklyUnit})`
          : dict.status[recommended.status];

  let constrainedReason: string | null = null;
  if (kind === "switch" && constrainedAccount) {
    const lowAcc = constrainedAccount.account;
    if (constrainedAccount.isExhausted) {
      constrainedReason = `${lowAcc.label} ${tRelay.hitLimitShort}`;
    } else if (constrainedAccount.lowScope === "weekly" && constrainedAccount.weeklyQuota) {
      const unit = `${lowAcc.weeklyRule.durationDays}${locale === "id" ? "h" : "d"}`;
      constrainedReason = `${lowAcc.label} ${tRelay.downTo} ${constrainedAccount.weeklyQuota.remainingPct}% (${unit})`;
    } else if (constrainedAccount.shortQuota) {
      const lowHours =
        Math.round((lowAcc.shortRule.durationMinutes / 60) * 10) / 10;
      const unit = `${lowHours}${locale === "id" ? "j" : "h"}`;
      constrainedReason = `${lowAcc.label} ${tRelay.downTo} ${constrainedAccount.shortQuota.remainingPct}% (${unit})`;
    }
  }

  const stripClasses =
    kind === "switch"
      ? "border-status-soon/45 bg-status-soon/10"
      : kind === "all-cooldown"
        ? "border-status-limit/40 bg-status-limit/10"
        : "border-border bg-surface-elevated";

  const badgeClasses =
    kind === "switch"
      ? "bg-status-soon/20 text-status-soon"
      : kind === "all-cooldown"
        ? "bg-status-limit/18 text-status-limit"
        : "bg-accent/14 text-accent";

  const badgeLabel =
    kind === "switch"
      ? tRelay.switchLabel
      : kind === "all-cooldown"
        ? tRelay.allCooldownLabel
        : tRelay.bestLabel;

  const Icon =
    kind === "switch" ? ArrowLeftRight : kind === "all-cooldown" ? Clock : Zap;

  const canStartNow = kind !== "all-cooldown" && recommended.status === "READY";
  const canFocusCard =
    (kind !== "all-cooldown" || Boolean(recommended.effectiveUnlockAt)) &&
    Boolean(onSelectAccount) &&
    !canStartNow &&
    selectedAccountId !== recAccount.id;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border ${
        compact ? "px-3 py-2 text-xs" : "px-3.5 py-2.5 text-xs sm:px-4"
      } ${stripClasses}`}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tracking-wide uppercase ${badgeClasses}`}
        >
          <Icon className="size-3 shrink-0" aria-hidden="true" />
          <span>{badgeLabel}</span>
        </span>

        {kind === "all-cooldown" ? (
          <p className="min-w-0 text-ink">
            {recommended.effectiveUnlockAt ? tRelay.earliestUnlock : tRelay.unknownUnlock}{" "}
            {recommended.effectiveUnlockAt && <strong className="font-semibold">{recAccount.label}</strong>}
            {recommended.effectiveUnlockAt ? (
              <span className="nr-tabular font-mono text-ink-muted">
                {" "}
                · {formatWeekdayClock(recommended.effectiveUnlockAt, locale)}
              </span>
            ) : null}
          </p>
        ) : (
          <p className="min-w-0 text-ink">
            <strong className="font-semibold">{recAccount.label}</strong>
            <span className="nr-tabular font-mono text-ink-muted">
              {" "}
              · {recMeta}
            </span>
            {constrainedReason ? (
              <span className="text-ink-muted"> · {constrainedReason}</span>
            ) : null}
          </p>
        )}
      </div>

      {canStartNow ? (
        <button
          type="button"
          onClick={() => onStartAccount(recAccount)}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-accent px-2.5 text-[11px] font-semibold text-accent-ink transition-opacity hover:opacity-90"
        >
          {recAccount.launcherUrl && !compact ? (
            <>
              <ExternalLink className="size-3" aria-hidden="true" />
              <span>{tAcc.openAndStart}</span>
            </>
          ) : (
            <>
              <Play className="size-3" aria-hidden="true" />
              <span>{tAcc.startNow}</span>
            </>
          )}
        </button>
      ) : canFocusCard && onSelectAccount ? (
        <button
          type="button"
          onClick={() => onSelectAccount(recAccount.id)}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-lg border border-border bg-surface px-2.5 text-[11px] font-semibold text-ink transition-colors hover:border-accent/60 hover:text-accent"
        >
          {tRelay.focusButton}
        </button>
      ) : null}
    </div>
  );
}
