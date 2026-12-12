"use client";

import Link from "next/link";
import { Clock, Coffee, Maximize2, RefreshCw } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { getDictionary, type Locale } from "@/lib/i18n";

interface PocketHeaderProps {
  locale: Locale;
  summaryText: string | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  wakeLockActive: boolean;
  onToggleWakeLock: () => void;
}

/**
 * Sticky, single-row mobile-first header for `/pocket` exposing only the top
 * quick-mode actions: Refresh (bidirectional get/send), Keep Awake, and Full View.
 */
export function PocketHeader({
  locale,
  summaryText,
  isRefreshing,
  onRefresh,
  wakeLockActive,
  onToggleWakeLock,
}: PocketHeaderProps) {
  const dict = getDictionary(locale);

  return (
    <header
      data-pocket-header=""
      className="sticky top-0 z-20 -mx-3 flex items-center justify-between gap-2 border-b border-border/75 bg-canvas/90 px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top,0px))] backdrop-blur-md sm:-mx-4 sm:px-4"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          href="/"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-ink transition-opacity hover:opacity-90"
          aria-label={SITE_CONFIG.name}
        >
          <Clock className="size-4.5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-display text-base font-bold leading-tight tracking-tight text-balance text-ink">
            {dict.pocket.badge}
          </h1>
          <p className="truncate font-mono text-[11px] leading-tight text-ink-muted">
            {summaryText ?? SITE_CONFIG.name}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label={
            isRefreshing ? dict.pocket.refreshing : dict.pocket.refreshAriaLabel
          }
          title={dict.pocket.refreshAriaLabel}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-elevated px-0 text-xs font-semibold text-ink transition-colors hover:border-accent/55 hover:text-accent motion-safe:active:scale-[0.97] disabled:opacity-70 min-[390px]:px-3"
        >
          <RefreshCw
            className={`size-4 shrink-0 ${
              isRefreshing ? "motion-safe:animate-spin text-accent" : ""
            }`}
            aria-hidden="true"
          />
          <span className="hidden min-[390px]:inline">
            {isRefreshing ? dict.pocket.refreshing : dict.pocket.refresh}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleWakeLock}
          aria-pressed={wakeLockActive}
          aria-label={dict.pocket.keepAwake}
          title={dict.pocket.keepAwake}
          className={`grid min-h-11 min-w-11 shrink-0 cursor-pointer place-items-center rounded-xl border transition-colors motion-safe:active:scale-[0.97] ${
            wakeLockActive
              ? "border-accent/55 bg-accent/14 text-accent hover:bg-accent/20"
              : "border-border bg-surface-elevated text-ink-muted hover:border-border-strong hover:text-ink"
          }`}
        >
          <Coffee className="size-4" aria-hidden="true" />
        </button>

        <Link
          href="/"
          aria-label={dict.pocket.fullView}
          title={dict.pocket.fullView}
          className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl border border-border bg-surface-elevated text-ink-muted transition-colors hover:border-accent/55 hover:text-accent motion-safe:active:scale-[0.97]"
        >
          <Maximize2 className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
