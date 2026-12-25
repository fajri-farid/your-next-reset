"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink, Plus, Smartphone } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useToast } from "@/components/ui/ToastProvider";
import { SITE_CONFIG } from "@/config/site";
import { openPocketPopup } from "@/features/pocket/utils/open-pocket-window";
import { SyncStatusButton } from "@/features/sync/components/SyncStatusButton";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { SyncStatus } from "@/lib/sync/types";

interface SiteHeaderProps {
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  onOpenAddAccount?: () => void;
  syncStatus?: SyncStatus;
  onOpenSync?: () => void;
  pocketHref?: string;
  showBackLink?: boolean;
}

export function SiteHeader({
  locale,
  onChangeLocale,
  onOpenAddAccount,
  syncStatus,
  onOpenSync,
  pocketHref = "/pocket",
  showBackLink = false,
}: SiteHeaderProps) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const { pushToast } = useToast();

  const handleOpenPocketPopup = () => {
    const opened = openPocketPopup();
    if (!opened) {
      pushToast({ variant: "info", title: dict.pocket.popoutBlockedToast });
      router.push("/pocket");
    }
  };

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
            <Link href="/" className="inline-flex min-h-6 items-center hover:text-accent">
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
            <ArrowLeft className="mr-1 inline size-4" aria-hidden="true" />{dict.backToTracker}
          </Link>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {onOpenSync && syncStatus ? (
              <SyncStatusButton
                status={syncStatus}
                locale={locale}
                onClick={onOpenSync}
              />
            ) : null}
            <div className="inline-flex h-10 sm:h-8 items-center overflow-hidden rounded-lg border border-border bg-surface-elevated">
              <Link
                href={pocketHref}
                className="inline-flex h-full items-center gap-1.5 px-2.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted hover:text-accent"
              >
                <Smartphone className="size-3.5" aria-hidden="true" />
                <span>{dict.pocket.navLabel}</span>
              </Link>
              <button
                type="button"
                onClick={handleOpenPocketPopup}
                aria-label={dict.pocket.popoutLabel}
                title={dict.pocket.popoutLabel}
                className="hidden h-full cursor-pointer items-center border-l border-border px-2 text-ink-muted transition-colors hover:bg-surface-muted hover:text-accent sm:inline-flex"
              >
                <ExternalLink className="size-3" aria-hidden="true" />
              </button>
            </div>
            {onOpenAddAccount ? (
              <button
                type="button"
                onClick={onOpenAddAccount}
                className="inline-flex h-10 sm:h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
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
            aria-label={locale === "id" ? "Pilih bahasa" : "Choose language"}
            className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5"
          >
            <button
              type="button"
              lang="en"
              aria-label="EN · English"
              aria-pressed={locale === "en"}
              onClick={() => onChangeLocale("en")}
              className={`min-h-10 min-w-10 rounded-md px-2 py-1 font-mono sm:min-h-7 sm:min-w-8 text-xs font-semibold transition-colors ${
                locale === "en"
                  ? "bg-accent text-accent-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              lang="id"
              aria-label="ID · Bahasa Indonesia"
              aria-pressed={locale === "id"}
              onClick={() => onChangeLocale("id")}
              className={`min-h-10 min-w-10 rounded-md px-2 py-1 font-mono sm:min-h-7 sm:min-w-8 text-xs font-semibold transition-colors ${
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
