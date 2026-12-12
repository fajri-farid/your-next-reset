"use client";

import { useId, useRef, useState } from "react";
import { Gauge, X } from "lucide-react";
import type { AccountConfig } from "@/features/accounts/types";
import { QuotaPresetInput } from "@/features/tracker/components/QuotaPresetInput";
import {
  formatQuotaAge,
  pickTightestQuotaTone,
  type EffectiveQuotaSnapshot,
  type QuotaTone,
} from "@/features/tracker/engine/quota-remaining";
import { getDictionary, type Locale } from "@/lib/i18n";

interface QuotaChipButtonProps {
  account: AccountConfig;
  shortQuota: EffectiveQuotaSnapshot | null;
  weeklyQuota: EffectiveQuotaSnapshot | null;
  locale: Locale;
  compact?: boolean;
  onUpdateQuota: (scope: "short" | "weekly", remainingPct: number | null) => void;
}

const CHIP_TONE_CLASSES: Record<QuotaTone, string> = {
  healthy:
    "border-status-ready/40 bg-status-ready/12 text-status-ready hover:bg-status-ready/18",
  low: "border-status-soon/45 bg-status-soon/14 text-status-soon hover:bg-status-soon/20",
  critical:
    "border-status-limit/45 bg-status-limit/14 text-status-limit hover:bg-status-limit/20",
};

/**
 * Compact 1-chip quota indicator & top-layer anchored popover (`popover="auto"`)
 * for recording 5h and 7d remaining percentages (`% left`) across Cards, Compact rows,
 * and Pocket cards without clipping inside `overflow-hidden` containers.
 */
export function QuotaChipButton({
  account,
  shortQuota,
  weeklyQuota,
  locale,
  compact = false,
  onUpdateQuota,
}: QuotaChipButtonProps) {
  const dict = getDictionary(locale);
  const tQ = dict.quota;
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [activeScope, setActiveScope] = useState<"short" | "weekly">("short");

  const shortHoursValue =
    Math.round((account.shortRule.durationMinutes / 60) * 10) / 10;
  const shortUnit = `${shortHoursValue}${locale === "id" ? "j" : "h"}`;
  const weeklyUnit = `${account.weeklyRule.durationDays}${locale === "id" ? "h" : "d"}`;

  const tightestTone = pickTightestQuotaTone(shortQuota, weeklyQuota);
  const hasAnyQuota = Boolean(shortQuota || weeklyQuota);

  let chipLabel: string;
  if (shortQuota && weeklyQuota) {
    chipLabel = `${shortUnit} ${shortQuota.remainingPct}% · ${weeklyUnit} ${weeklyQuota.remainingPct}%`;
  } else if (shortQuota) {
    chipLabel = compact
      ? `${shortUnit} ${shortQuota.remainingPct}%`
      : `${shortQuota.remainingPct}% ${tQ.leftSuffix}`;
  } else if (weeklyQuota) {
    chipLabel = `${weeklyUnit} ${weeklyQuota.remainingPct}%`;
  } else {
    chipLabel = tQ.chipUnset;
  }

  const activeSnapshot = activeScope === "weekly" ? weeklyQuota : shortQuota;
  const isStaleDisplay = Boolean(
    (shortQuota?.isStale && (!weeklyQuota || weeklyQuota.isStale)) ||
      (!shortQuota && weeklyQuota?.isStale),
  );

  const supportsNativePopover = () =>
    typeof HTMLElement !== "undefined" &&
    Object.hasOwn(HTMLElement.prototype, "popover");

  const closePopover = () => {
    const el = popoverRef.current;
    if (!el) return;
    if (supportsNativePopover()) {
      try {
        if (el.matches(":popover-open")) el.hidePopover();
      } catch {
        el.classList.remove(":popover-open");
      }
    } else {
      el.classList.remove(":popover-open");
    }
  };

  const handleFallbackToggle = () => {
    if (supportsNativePopover()) return;
    popoverRef.current?.classList.toggle(":popover-open");
  };

  const tooltipText = shortQuota
    ? `${shortUnit}: ${shortQuota.remainingPct}% ${tQ.leftSuffix} (${tQ.checkedPrefix} ${formatQuotaAge(shortQuota.ageMinutes, locale)})`
    : weeklyQuota
      ? `${weeklyUnit}: ${weeklyQuota.remainingPct}% ${tQ.leftSuffix} (${tQ.checkedPrefix} ${formatQuotaAge(weeklyQuota.ageMinutes, locale)})`
      : `${tQ.editAriaPrefix} ${account.label}`;

  return (
    <div
      className="inline-flex shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        popoverTarget={popoverId}
        onClick={handleFallbackToggle}
        title={tooltipText}
        aria-label={`${tQ.editAriaPrefix} ${account.label}`}
        className={`nr-tabular inline-flex cursor-pointer items-center gap-1 rounded-full border font-mono font-semibold whitespace-nowrap transition-colors ${
          compact ? "h-6 px-2 text-[10px]" : "h-7 px-2.5 text-[11px]"
        } ${
          tightestTone
            ? CHIP_TONE_CLASSES[tightestTone]
            : "border-dashed border-border-strong/80 bg-surface-elevated/80 text-ink-muted hover:border-accent/60 hover:text-ink"
        } ${isStaleDisplay && hasAnyQuota ? "opacity-80" : ""}`}
      >
        <Gauge className={compact ? "size-3 shrink-0" : "size-3.5 shrink-0"} aria-hidden="true" />
        <span>{chipLabel}</span>
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        {...({ popover: "auto" } as Record<string, string>)}
        className="nr-quota-popover"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <div className="min-w-0">
            <p className="truncate font-display text-xs font-bold text-ink">
              {tQ.popoverTitle} · {account.label}
            </p>
          </div>
          <button
            type="button"
            onClick={closePopover}
            aria-label={dict.quickModal.close}
            className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-2.5 p-3">
          {account.weeklyRule.enabled ? (
            <div
              role="tablist"
              aria-label={tQ.popoverTitle}
              className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface-muted p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeScope === "short"}
                onClick={() => setActiveScope("short")}
                className={`nr-tabular rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                  activeScope === "short"
                    ? "bg-accent text-accent-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {shortUnit}
                {shortQuota ? ` · ${shortQuota.remainingPct}%` : ""}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeScope === "weekly"}
                onClick={() => setActiveScope("weekly")}
                className={`nr-tabular rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                  activeScope === "weekly"
                    ? "bg-accent text-accent-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {weeklyUnit}
                {weeklyQuota ? ` · ${weeklyQuota.remainingPct}%` : ""}
              </button>
            </div>
          ) : null}

          <QuotaPresetInput
            currentPct={activeSnapshot?.remainingPct ?? null}
            leftSuffix={tQ.leftSuffix}
            customPlaceholder={tQ.customPlaceholder}
            applyLabel={tQ.applyCustom}
            clearLabel={tQ.clearButton}
            showClear={Boolean(
              activeScope === "weekly"
                ? account.state.weekly.quota
                : account.state.short.quota,
            )}
            onSelectPct={(pct) => {
              onUpdateQuota(activeScope, pct);
              closePopover();
            }}
            onClear={() => {
              onUpdateQuota(activeScope, null);
              closePopover();
            }}
          />

          <div className="flex flex-col gap-1 border-t border-border/70 pt-2 text-[11px] text-ink-muted">
            {activeSnapshot ? (
              <p className="nr-tabular">
                {activeSnapshot.inferredFromHitLimit
                  ? tQ.hitLimitInferred
                  : `${tQ.checkedPrefix} ${formatQuotaAge(activeSnapshot.ageMinutes, locale)}`}
                {activeSnapshot.isStale ? ` · ${tQ.staleHint}` : ""}
              </p>
            ) : (
              <p>{tQ.zeroMarksLimitHint}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
