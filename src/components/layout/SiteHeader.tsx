"use client";

import Link from "next/link";
import { Clock, Plus } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { SITE_CONFIG } from "@/config/site";
import { SyncStatusButton } from "@/features/sync/components/SyncStatusButton";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { SyncStatus } from "@/lib/sync/types";

interface SiteHeaderProps {
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  onOpenAddAccount?: () => void;
  syncStatus?: SyncStatus;
  onOpenSync?: () => void;
  showBackLink?: boolean;
}

export function SiteHeader({
  locale,
  onChangeLocale,
  onOpenAddAccount,
  syncStatus,
  onOpenSync,
  showBackLink = false,
}: SiteHeaderProps) {
  const dict = getDictionary(locale);

  return (
    <header className="nr-card flex flex-col gap-3.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/"
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-ink transition-opacity hover:opacity-90 sm:size-10"
          aria-label={SITE_CONFIG.name}
        >
          <Clock className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-display text-lg font-bold tracking-tight text-ink sm:text-2xl">
            <Link href="/" className="hover:text-accent">
              {SITE_CONFIG.name}
            </Link>
          </h1>
          <p className="text-xs leading-snug text-ink-muted sm:text-sm">
            {dict.appTagline}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
        {showBackLink ? (
          <Link
            href="/"
            className="rounded-lg border border-border bg-surface-elevated px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted"
          >
            ← {dict.backToTracker}
          </Link>
        ) : (
          <div className="flex items-center gap-2">
            {onOpenSync && syncStatus ? (
              <SyncStatusButton
                status={syncStatus}
                locale={locale}
                onClick={onOpenSync}
              />
            ) : null}
            {onOpenAddAccount ? (
              <button
                type="button"
                onClick={onOpenAddAccount}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {dict.addAccount}
              </button>
            ) : null}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <ThemeToggle label={dict.toggleTheme} />

          <div
            role="group"
            aria-label="Language switcher"
            className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5"
          >
            <button
              type="button"
              aria-pressed={locale === "en"}
              onClick={() => onChangeLocale("en")}
              className={`rounded-md px-2 py-1 font-mono text-xs font-semibold transition-colors ${
                locale === "en"
                  ? "bg-accent text-accent-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={locale === "id"}
              onClick={() => onChangeLocale("id")}
              className={`rounded-md px-2 py-1 font-mono text-xs font-semibold transition-colors ${
                locale === "id"
                  ? "bg-accent text-accent-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              ID
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
