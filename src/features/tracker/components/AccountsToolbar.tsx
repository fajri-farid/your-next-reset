"use client";

import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type { AccountConfig, ProviderId } from "@/features/accounts/types";
import { getDictionary, type Locale } from "@/lib/i18n";
import {
  ArrowDown,
  Bell,
  BellRing,
  CalendarClock,
  Globe,
  LayoutGrid,
  List,
} from "lucide-react";

export type AccountsViewMode = "cards" | "compact";

interface AccountsToolbarProps {
  accounts: AccountConfig[];
  locale: Locale;
  providerFilter: ProviderId | "all";
  viewMode: AccountsViewMode;
  upcomingGlobalCount: number;
  notificationsEnabled: boolean;
  /** True when alerts also arrive while the app is closed (background push). */
  notificationsInBackground?: boolean;
  onOpenGlobalResets: () => void;
  onToggleNotifications: () => void;
  onChangeProviderFilter: (filter: ProviderId | "all") => void;
  onChangeViewMode: (mode: AccountsViewMode) => void;
  onJumpToSchedule: () => void;
}

const PROVIDER_ORDER: ProviderId[] = ["claude", "chatgpt", "antigravity"];

/**
 * Header toolbar for the accounts section: provides a 1-tap Jump to Today's Schedule
 * shortcut (especially helpful on mobile), plus progressive density toggle and provider
 * filters that only appear once 3+ accounts are tracked.
 */
export function AccountsToolbar({
  accounts,
  locale,
  providerFilter,
  viewMode,
  upcomingGlobalCount,
  notificationsEnabled,
  notificationsInBackground = false,
  onOpenGlobalResets,
  onToggleNotifications,
  onChangeProviderFilter,
  onChangeViewMode,
  onJumpToSchedule,
}: AccountsToolbarProps) {
  const dict = getDictionary(locale);
  const tAcc = dict.accountsSection;
  const tRem = dict.reminders;
  const tSpec = dict.specialResets;
  const showScaleControls = accounts.length >= 3;

  const providerCounts = PROVIDER_ORDER.map((provider) => ({
    provider,
    label: PROVIDER_PRESETS[provider].displayName,
    count: accounts.filter((a) => a.provider === provider).length,
  })).filter((entry) => entry.count > 0);

  const showProviderFilter = showScaleControls && providerCounts.length >= 2;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2
            id="accounts-heading"
            tabIndex={-1}
            className="font-display text-lg font-bold tracking-tight text-ink focus:outline-none sm:text-xl"
          >
            {tAcc.title}
          </h2>
          {accounts.length >= 3 ? (
            <span className="nr-tabular rounded-full border border-border bg-surface-muted px-2 py-0.5 font-mono text-xs font-semibold text-ink-muted">
              {accounts.length}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showScaleControls ? (
            <div
              role="group"
              aria-label={tAcc.viewCards}
              className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "cards"}
                aria-label={tAcc.viewCards}
                title={tAcc.viewCards}
                onClick={() => onChangeViewMode("cards")}
                className={`grid size-7 cursor-pointer place-items-center rounded-md transition-colors ${
                  viewMode === "cards"
                    ? "bg-accent text-accent-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <LayoutGrid className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "compact"}
                aria-label={tAcc.viewCompact}
                title={tAcc.viewCompact}
                onClick={() => onChangeViewMode("compact")}
                className={`grid size-7 cursor-pointer place-items-center rounded-md transition-colors ${
                  viewMode === "compact"
                    ? "bg-accent text-accent-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <List className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={onOpenGlobalResets}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              upcomingGlobalCount > 0
                ? "border-accent/55 bg-accent/12 text-accent hover:bg-accent/18"
                : "border-border bg-surface-elevated text-ink-muted hover:border-accent/60 hover:text-ink"
            }`}
          >
            <Globe className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{tSpec.globalButton}</span>
            {upcomingGlobalCount > 0 ? (
              <span className="nr-tabular inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] leading-none font-bold text-accent-ink">
                {upcomingGlobalCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            aria-pressed={notificationsEnabled}
            title={
              notificationsInBackground ? dict.push.buttonOnTitle : undefined
            }
            onClick={onToggleNotifications}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              notificationsEnabled
                ? "border-accent/55 bg-accent/12 text-accent hover:bg-accent/18"
                : "border-border bg-surface-elevated text-ink-muted hover:border-accent/60 hover:text-ink"
            }`}
          >
            {notificationsEnabled ? (
              <BellRing className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Bell className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {notificationsEnabled ? tRem.notifOn : tRem.notifEnable}
            </span>
          </button>

          <a
            href="#today-schedule"
            onClick={(e) => {
              e.preventDefault();
              onJumpToSchedule();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-2.5 text-xs font-semibold text-ink transition-colors hover:border-accent/60 hover:text-accent motion-safe:active:scale-[0.98]"
          >
            <CalendarClock
              className="size-3.5 shrink-0 text-accent"
              aria-hidden="true"
            />
            <span>{tAcc.jumpToSchedule}</span>
            <ArrowDown
              className="size-3 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>

      {showProviderFilter ? (
        <div
          role="group"
          aria-label={tAcc.filterAll}
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          <button
            type="button"
            aria-pressed={providerFilter === "all"}
            onClick={() => onChangeProviderFilter("all")}
            className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
              providerFilter === "all"
                ? "border-accent bg-accent text-accent-ink"
                : "border-border bg-surface text-ink-muted hover:border-border-strong hover:text-ink"
            }`}
          >
            {tAcc.filterAll} ({accounts.length})
          </button>

          {providerCounts.map(({ provider, label, count }) => (
            <button
              key={provider}
              type="button"
              aria-pressed={providerFilter === provider}
              onClick={() => onChangeProviderFilter(provider)}
              className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                providerFilter === provider
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-border bg-surface text-ink-muted hover:border-border-strong hover:text-ink"
              }`}
            >
              {label} ({count})
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
