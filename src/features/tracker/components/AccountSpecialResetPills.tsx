"use client";

import { Globe, Layers, Ticket } from "lucide-react";
import type {
  AccountBonusReset,
  GlobalResetEvent,
} from "@/features/accounts/types";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatDurationShort, formatWeekdayClock } from "@/lib/time/format";

interface AccountSpecialResetPillsProps {
  activeBonuses: readonly AccountBonusReset[];
  applicableGlobals: readonly GlobalResetEvent[];
  now: Date;
  locale: Locale;
  onManageBonusResets: () => void;
  onManageGlobalResets: () => void;
}

/**
 * Single-row interactive pill strip on an AccountCard showing at most the nearest
 * Global Reset and nearest Banked/Voucher entry, plus clickable icon `+N` overflow
 * pills so card height stays consistent regardless of how many entries exist.
 */
export function AccountSpecialResetPills({
  activeBonuses,
  applicableGlobals,
  now,
  locale,
  onManageBonusResets,
  onManageGlobalResets,
}: AccountSpecialResetPillsProps) {
  if (activeBonuses.length === 0 && applicableGlobals.length === 0) {
    return null;
  }

  const t = getDictionary(locale).specialResets;
  const nearestGlobal = applicableGlobals[0] ?? null;
  const extraGlobals = Math.max(0, applicableGlobals.length - 1);

  const nearestBonus = activeBonuses[0] ?? null;
  const extraBonuses = Math.max(0, activeBonuses.length - 1);

  const bonusRawTime = nearestBonus
    ? nearestBonus.mode === "scheduled"
      ? nearestBonus.scheduledAt
      : nearestBonus.expiresAt
    : null;
  const bonusAt = bonusRawTime ? new Date(bonusRawTime) : null;
  const bonusRemMins = bonusAt
    ? Math.max(1, Math.ceil((bonusAt.getTime() - now.getTime()) / 60000))
    : null;
  const BonusIcon = nearestBonus?.kind === "banked" ? Layers : Ticket;
  const bonusKindLabel =
    nearestBonus?.kind === "banked" ? t.kindBanked : t.kindVoucher;

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      onClick={(e) => e.stopPropagation()}
    >
      {nearestGlobal ? (
        <>
          <button
            type="button"
            onClick={onManageGlobalResets}
            className="inline-flex h-6 max-w-full cursor-pointer items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2.5 text-[11px] font-semibold whitespace-nowrap text-accent transition-colors hover:bg-accent/18"
          >
            <Globe className="size-3 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">
              {t.sourceGlobal} ·{" "}
              {formatWeekdayClock(new Date(nearestGlobal.resetsAt), locale)}
            </span>
          </button>

          {extraGlobals > 0 ? (
            <button
              type="button"
              onClick={onManageGlobalResets}
              aria-label={`${t.globalModalTitle} (+${extraGlobals})`}
              title={t.globalModalTitle}
              className="nr-tabular inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-accent/35 bg-surface-elevated px-2 font-mono text-[11px] font-semibold whitespace-nowrap text-accent transition-colors hover:bg-accent/12"
            >
              <Globe className="size-3 shrink-0" aria-hidden="true" />
              <span>+{extraGlobals}</span>
            </button>
          ) : null}
        </>
      ) : null}

      {nearestBonus ? (
        <>
          <button
            type="button"
            onClick={onManageBonusResets}
            className="inline-flex h-6 max-w-full cursor-pointer items-center gap-1 rounded-full border border-status-soon/45 bg-status-soon/12 px-2.5 text-[11px] font-semibold whitespace-nowrap text-ink transition-colors hover:border-accent/55"
          >
            <BonusIcon
              className="size-3 shrink-0 text-status-soon"
              aria-hidden="true"
            />
            <span className="min-w-0 truncate">
              {nearestBonus.label ? nearestBonus.label : bonusKindLabel}
              {bonusRemMins
                ? ` · ${formatDurationShort(bonusRemMins, locale)}`
                : ` · ${t.onDemandBadge}`}
            </span>
          </button>

          {extraBonuses > 0 ? (
            <button
              type="button"
              onClick={onManageBonusResets}
              aria-label={`${t.bonusModalTitle} (+${extraBonuses})`}
              title={t.bonusModalTitle}
              className="nr-tabular inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-status-soon/40 bg-surface-elevated px-2 font-mono text-[11px] font-semibold whitespace-nowrap text-ink transition-colors hover:border-accent/55"
            >
              <BonusIcon
                className="size-3 shrink-0 text-status-soon"
                aria-hidden="true"
              />
              <span>+{extraBonuses}</span>
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
