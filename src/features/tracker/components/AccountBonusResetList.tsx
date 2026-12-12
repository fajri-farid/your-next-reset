"use client";

import { Check, Layers, Plus, Ticket, Trash2 } from "lucide-react";
import type {
  AccountBonusReset,
  ResetImpactScope,
} from "@/features/accounts/types";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatDurationShort, formatWeekdayClock } from "@/lib/time/format";

interface AccountBonusResetListProps {
  entries: readonly AccountBonusReset[];
  now: Date;
  locale: Locale;
  isAtLimit: boolean;
  onRequestAdd: () => void;
  onMarkUsed: (bonusId: string) => void;
  onDelete: (bonusId: string) => void;
}

/**
 * Mobile-friendly view list of an account's Banked & Voucher resets with active
 * entries first, touch-friendly Mark Used / Remove actions, and a quick Add CTA.
 */
export function AccountBonusResetList({
  entries,
  now,
  locale,
  isAtLimit,
  onRequestAdd,
  onMarkUsed,
  onDelete,
}: AccountBonusResetListProps) {
  const t = getDictionary(locale).specialResets;

  const getScopeLabel = (s: ResetImpactScope) =>
    s === "both" ? t.scopeBoth : s === "short" ? t.scopeShort : t.scopeWeekly;

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-7 text-center">
        <p className="text-xs text-ink-muted">{t.bonusEmpty}</p>
        <button
          type="button"
          onClick={onRequestAdd}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          <span>{t.addBonusButton}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {entries.map((entry) => {
          const rawAt =
            entry.mode === "scheduled" ? entry.scheduledAt : entry.expiresAt;
          const at = rawAt ? new Date(rawAt) : null;
          const isUsed = Boolean(entry.usedAt);
          const isExpired =
            !isUsed && at !== null && at.getTime() <= now.getTime();
          const isActive = !isUsed && !isExpired;
          const remMins =
            at && isActive
              ? Math.max(1, Math.ceil((at.getTime() - now.getTime()) / 60000))
              : null;

          return (
            <li
              key={entry.id}
              className={`flex flex-col gap-2 rounded-lg border px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
                isActive
                  ? "border-accent/35 bg-accent/8"
                  : "border-border bg-surface-muted/50 opacity-65"
              }`}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {entry.kind === "voucher" ? (
                    <Ticket
                      className="size-3.5 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                  ) : (
                    <Layers
                      className="size-3.5 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-semibold text-ink">
                    {entry.kind === "voucher" ? t.kindVoucher : t.kindBanked}
                  </span>
                  <span className="inline-flex h-5 items-center rounded border border-border bg-surface-elevated px-1.5 font-mono text-[11px] whitespace-nowrap text-ink-muted">
                    {getScopeLabel(entry.scope)}
                  </span>
                  {isUsed ? (
                    <span className="inline-flex h-5 items-center rounded-full bg-surface-muted px-2 text-[10px] font-semibold whitespace-nowrap text-ink-muted">
                      {t.usedBadge}
                    </span>
                  ) : isExpired ? (
                    <span className="inline-flex h-5 items-center rounded-full bg-status-limit/14 px-2 text-[10px] font-semibold whitespace-nowrap text-status-limit">
                      {t.expiredBadge}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted">
                  {entry.mode === "scheduled" && at ? (
                    <span className="nr-tabular font-mono whitespace-nowrap text-ink">
                      {formatWeekdayClock(at, locale)}
                      {remMins
                        ? ` (${formatDurationShort(remMins, locale)})`
                        : ""}
                    </span>
                  ) : (
                    <span className="whitespace-nowrap">
                      {t.onDemandBadge}
                      {at
                        ? ` · ${t.expiresPrefix} ${formatWeekdayClock(at, locale)}`
                        : ""}
                    </span>
                  )}
                  {entry.label ? (
                    <span className="min-w-0 break-words">· {entry.label}</span>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-1.5 border-t border-border/60 pt-2 sm:border-t-0 sm:pt-0">
                {isActive ? (
                  <button
                    type="button"
                    onClick={() => onMarkUsed(entry.id)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border bg-surface-elevated px-2.5 text-[11px] font-semibold whitespace-nowrap text-ink transition-colors hover:border-accent/60 hover:text-accent sm:h-7"
                  >
                    <Check className="size-3 shrink-0" aria-hidden="true" />
                    <span>{t.markUsedButton}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onDelete(entry.id)}
                  aria-label={t.deleteEntry}
                  title={t.deleteEntry}
                  className="grid size-8 cursor-pointer place-items-center rounded-lg text-ink-muted transition-colors hover:bg-status-limit/14 hover:text-status-limit sm:size-7"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <p className="text-[11px] text-ink-muted">{t.autoPruneNote}</p>
        {!isAtLimit ? (
          <button
            type="button"
            onClick={onRequestAdd}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-accent/45 bg-accent/10 px-3 text-xs font-semibold whitespace-nowrap text-accent transition-colors hover:bg-accent/18"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>{t.tabAdd}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
