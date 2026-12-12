"use client";

import { Globe, Settings2 } from "lucide-react";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type {
  GlobalResetEvent,
  ResetImpactScope,
} from "@/features/accounts/types";
import { getUpcomingGlobalResets } from "@/features/tracker/engine/effective-reset";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatDurationShort, formatWeekdayClock } from "@/lib/time/format";

interface GlobalResetStripProps {
  globalResets: readonly GlobalResetEvent[] | undefined;
  now: Date;
  locale: Locale;
  onManage: () => void;
}

function getScopeLabel(
  scope: ResetImpactScope,
  t: ReturnType<typeof getDictionary>["specialResets"],
): string {
  if (scope === "both") return t.scopeBoth;
  if (scope === "short") return t.scopeShort;
  return t.scopeWeekly;
}

/**
 * Compact top telemetry banner summarizing the nearest upcoming Global Reset event
 * across the workspace so users can immediately see earlier reset windows.
 */
export function GlobalResetStrip({
  globalResets,
  now,
  locale,
  onManage,
}: GlobalResetStripProps) {
  const upcoming = getUpcomingGlobalResets(globalResets, now);
  if (upcoming.length === 0) return null;

  const t = getDictionary(locale).specialResets;
  const nearest = upcoming[0];
  const at = new Date(nearest.resetsAt);
  const remainingMinutes = Math.max(
    1,
    Math.ceil((at.getTime() - now.getTime()) / 60000),
  );
  const targetLabel =
    nearest.target === "all"
      ? t.targetAll
      : PROVIDER_PRESETS[nearest.target].displayName;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2.5 text-xs sm:px-4">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold whitespace-nowrap text-accent">
          <Globe className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t.globalStripTitle}</span>
        </span>

        <span className="nr-tabular shrink-0 font-mono font-bold whitespace-nowrap text-ink">
          {formatDurationShort(remainingMinutes, locale)} ·{" "}
          {formatWeekdayClock(at, locale)}
        </span>

        <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-accent/35 bg-surface-elevated px-2 font-mono text-[11px] font-semibold whitespace-nowrap text-ink">
          {targetLabel}
        </span>

        <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-border bg-surface-elevated px-2 font-mono text-[11px] font-semibold whitespace-nowrap text-ink-muted">
          {getScopeLabel(nearest.scope, t)}
        </span>

        {nearest.label ? (
          <span className="max-w-full truncate text-ink-muted sm:max-w-52">
            {nearest.label}
          </span>
        ) : null}

        {upcoming.length > 1 ? (
          <button
            type="button"
            onClick={onManage}
            aria-label={`${t.globalStripManage} (+${upcoming.length - 1})`}
            title={t.globalStripManage}
            className="nr-tabular inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-accent/35 bg-surface-elevated px-2 font-mono text-[11px] font-semibold whitespace-nowrap text-accent transition-colors hover:bg-accent/15"
          >
            <Globe className="size-3 shrink-0" aria-hidden="true" />
            <span>+{upcoming.length - 1}</span>
          </button>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onManage}
        className="ml-auto inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-accent/45 bg-surface-elevated px-2.5 text-xs font-semibold whitespace-nowrap text-accent transition-colors hover:bg-accent/15"
      >
        <Settings2 className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{t.globalStripManage}</span>
      </button>
    </div>
  );
}
