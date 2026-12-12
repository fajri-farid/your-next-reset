"use client";

import { Globe, Plus, Trash2 } from "lucide-react";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type {
  GlobalResetEvent,
  GlobalResetTarget,
  ResetImpactScope,
} from "@/features/accounts/types";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatDurationShort, formatWeekdayClock } from "@/lib/time/format";

interface GlobalResetListProps {
  events: readonly GlobalResetEvent[];
  now: Date;
  locale: Locale;
  isAtLimit: boolean;
  onRequestAdd: () => void;
  onDelete: (eventId: string) => void;
}

/**
 * Mobile-friendly view list of saved Global Reset events with upcoming items on top,
 * passed reminders below, and a direct CTA to switch to the Add tab.
 */
export function GlobalResetList({
  events,
  now,
  locale,
  isAtLimit,
  onRequestAdd,
  onDelete,
}: GlobalResetListProps) {
  const t = getDictionary(locale).specialResets;

  const getScopeLabel = (s: ResetImpactScope) =>
    s === "both" ? t.scopeBoth : s === "short" ? t.scopeShort : t.scopeWeekly;

  const getTargetLabel = (tg: GlobalResetTarget) =>
    tg === "all" ? t.targetAll : PROVIDER_PRESETS[tg].displayName;

  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-7 text-center">
        <p className="text-xs text-ink-muted">{t.globalEmpty}</p>
        <button
          type="button"
          onClick={onRequestAdd}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          <span>{t.addGlobalButton}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {events.map((ev) => {
          const at = new Date(ev.resetsAt);
          const isPast = at.getTime() <= now.getTime();
          const remMins = Math.max(
            1,
            Math.ceil((at.getTime() - now.getTime()) / 60000),
          );
          return (
            <li
              key={ev.id}
              className={`flex items-start justify-between gap-2.5 rounded-lg border px-3 py-2.5 text-xs ${
                isPast
                  ? "border-border bg-surface-muted/50 opacity-65"
                  : "border-accent/35 bg-accent/8"
              }`}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Globe
                    className="size-3.5 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="nr-tabular font-mono font-bold whitespace-nowrap text-ink">
                    {formatWeekdayClock(at, locale)}
                  </span>
                  {isPast ? (
                    <span className="inline-flex h-5 items-center rounded-full bg-surface-muted px-2 text-[10px] font-semibold whitespace-nowrap text-ink-muted">
                      {t.passedBadge}
                    </span>
                  ) : (
                    <span className="nr-tabular font-mono text-[11px] whitespace-nowrap text-accent">
                      ({formatDurationShort(remMins, locale)})
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                  <span className="inline-flex h-5 items-center rounded border border-border bg-surface-elevated px-1.5 font-mono font-semibold whitespace-nowrap text-ink">
                    {getTargetLabel(ev.target)}
                  </span>
                  <span className="inline-flex h-5 items-center rounded border border-border bg-surface-elevated px-1.5 font-mono whitespace-nowrap">
                    {getScopeLabel(ev.scope)}
                  </span>
                  {ev.label ? (
                    <span className="min-w-0 break-words">{ev.label}</span>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDelete(ev.id)}
                aria-label={t.deleteEntry}
                title={t.deleteEntry}
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-ink-muted transition-colors hover:bg-status-limit/14 hover:text-status-limit"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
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
