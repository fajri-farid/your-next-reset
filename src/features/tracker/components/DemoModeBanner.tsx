"use client";

import { ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";

interface DemoModeBannerProps {
  locale: Locale;
  hasRealAccounts: boolean;
  compact?: boolean;
  onResetDemo: () => void;
  onExitDemo: () => void;
}

/**
 * Unambiguous status banner shown while interactive Demo Mode is active so visitors
 * always know edits are temporary and can reset or exit in one tap.
 */
export function DemoModeBanner({
  locale,
  hasRealAccounts,
  compact = false,
  onResetDemo,
  onExitDemo,
}: DemoModeBannerProps) {
  const copy = getDictionary(locale).demo;
  const exitLabel = hasRealAccounts ? copy.exitWithAccountsButton : copy.exitButton;

  return (
    <aside
      role="status"
      aria-label={copy.bannerTitle}
      className={`nr-card flex flex-col gap-3 border-accent/45 bg-accent/8 ${
        compact ? "p-3" : "px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
      }`}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <span
          className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent"
          aria-hidden="true"
        >
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-tight text-ink sm:text-sm">
            {copy.bannerTitle}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">{copy.bannerBody}</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onResetDemo}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3 text-xs font-semibold text-ink transition-colors hover:border-border-strong hover:bg-surface-muted sm:min-h-9"
        >
          <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{copy.resetButton}</span>
        </button>

        <button
          type="button"
          onClick={onExitDemo}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 sm:min-h-9"
        >
          <span>{exitLabel}</span>
          <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
