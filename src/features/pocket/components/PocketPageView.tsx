"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useToast } from "@/components/ui/ToastProvider";
import type { AccountConfig, ProviderId } from "@/features/accounts/types";
import { PocketAccountCard } from "@/features/pocket/components/PocketAccountCard";
import { PocketHeader } from "@/features/pocket/components/PocketHeader";
import { PocketPullConfirmDialog } from "@/features/pocket/components/PocketPullConfirmDialog";
import { useWakeLock } from "@/features/pocket/hooks/use-wake-lock";
import { EmptyAccountsState } from "@/features/tracker/components/EmptyAccountsState";
import { QuickInputDialog } from "@/features/tracker/components/QuickInputDialog";
import { RelaySignalStrip } from "@/features/tracker/components/RelaySignalStrip";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import { evaluateRelaySignal } from "@/features/tracker/engine/relay-signal";
import {
  buildQuotaUpdateToast,
  buildSmartBundleToast,
} from "@/features/tracker/utils/quota-toast";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import { useDynamicTabTitle } from "@/features/tracker/hooks/use-dynamic-tab-title";
import { useLiveClock } from "@/features/tracker/hooks/use-live-clock";
import { useLiveSync } from "@/hooks/use-live-sync";
import { useNextResetState } from "@/hooks/use-nextreset-state";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatClockHHMM, formatWeekdayClock } from "@/lib/time/format";

/**
 * Mobile-first Quick Mode view for `/pocket`. Focuses strictly on the top
 * glance-and-tap controls while keeping paired sync running silently behind
 * the Refresh button.
 */
export function PocketPageView() {
  const {
    state,
    hydrated,
    replaceState,
    reloadFromStorage,
    quickAddPreset,
    startShortWindow,
    applyPlatformReset,
    updateWindowQuota,
    applySmartQuotaBundle,
    markHitLimit,
    markFresh,
    clearWeeklyWindow,
    updatePreferences,
  } = useNextResetState();

  const now = useLiveClock(1000);
  const { pushToast } = useToast();
  const wakeLock = useWakeLock();

  const [quickAccountId, setQuickAccountId] = useState<string | null>(null);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const locale = state.preferences.locale;
  const dict = getDictionary(locale);
  const nextLocale: Locale = locale === "en" ? "id" : "en";

  const handleRemoteSyncUpdate = useCallback(() => {
    pushToast({
      variant: "info",
      title: dict.toasts.syncUpdatedFromOtherDevice,
    });
  }, [dict.toasts.syncUpdatedFromOtherDevice, pushToast]);

  const liveSync = useLiveSync({
    state,
    hydrated,
    replaceState,
    onRemoteUpdate: handleRemoteSyncUpdate,
  });

  useDynamicTabTitle(state.accounts, state.selectedAccountId, now);

  const effectiveNow = now ?? new Date(state.updatedAt);

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);

    try {
      const outcome = await liveSync.pullForPocket();
      if (outcome === "pulled") {
        pushToast({ variant: "ready", title: dict.pocket.refreshPulledToast });
      } else if (outcome === "up_to_date") {
        pushToast({ variant: "info", title: dict.pocket.refreshUpToDateToast });
      } else if (outcome === "confirm_needed") {
        // Handled interactively via `PocketPullConfirmDialog` without overwriting either side.
      } else if (outcome === "not_connected") {
        reloadFromStorage();
        pushToast({ variant: "info", title: dict.pocket.refreshLocalToast });
      } else if (outcome === "offline") {
        reloadFromStorage();
        pushToast({ variant: "info", title: dict.pocket.refreshOfflineToast });
      } else {
        pushToast({ variant: "limit", title: dict.pocket.refreshFailedToast });
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleResolvePocketPull = async (
    choice: "pull" | "push" | "cancel",
  ) => {
    const resolution = await liveSync.confirmPocketPull(choice);
    if (resolution === "pulled") {
      pushToast({ variant: "ready", title: dict.pocket.refreshPulledToast });
    } else if (resolution === "pushed") {
      pushToast({ variant: "ready", title: dict.pocket.refreshPushedToast });
    } else if (resolution === "offline") {
      pushToast({ variant: "info", title: dict.pocket.refreshOfflineToast });
    } else if (resolution === "error") {
      pushToast({ variant: "limit", title: dict.pocket.refreshFailedToast });
    }
  };

  const handleToggleWakeLock = async () => {
    const outcome = await wakeLock.toggle();
    if (outcome === "enabled") {
      pushToast({ variant: "ready", title: dict.pocket.keepAwakeOnToast });
    } else if (outcome === "disabled") {
      pushToast({ variant: "info", title: dict.pocket.keepAwakeOffToast });
    } else if (outcome === "unsupported") {
      pushToast({
        variant: "info",
        title: dict.pocket.keepAwakeUnsupportedToast,
      });
    } else {
      pushToast({ variant: "limit", title: dict.pocket.keepAwakeFailedToast });
    }
  };

  const handleQuickAdd = (provider: ProviderId) => {
    const created = quickAddPreset(provider);
    pushToast({
      variant: "ready",
      title: dict.toasts.accountAdded,
      body: created.label,
    });
  };

  const handleOpenAndStart = (account: AccountConfig) => {
    if (account.launcherUrl) {
      window.open(account.launcherUrl, "_blank", "noopener,noreferrer");
    }
    const result = startShortWindow(account.id, new Date());
    pushToast({
      variant: "ready",
      title: `${dict.toasts.windowStarted} · ${account.label}`,
      body: result
        ? `${dict.accountsSection.resetsAt} ${formatClockHHMM(result.resetsAt)}`
        : undefined,
    });
  };

  const handleHitLimit = (account: AccountConfig) => {
    markHitLimit(account.id);
    pushToast({
      variant: "limit",
      title: `${dict.toasts.hitLimitMarked} · ${account.label}`,
      body: account.state.short.resetsAt
        ? `${dict.accountsSection.unlocksAt} ${formatClockHHMM(
            new Date(account.state.short.resetsAt),
          )}`
        : undefined,
    });
  };

  const handleMarkFresh = (account: AccountConfig) => {
    markFresh(account.id);
    pushToast({
      variant: "ready",
      title: `${dict.toasts.markedFresh} · ${account.label}`,
    });
  };

  const handleOpenQuickModal = (accountId: string) => {
    setQuickAccountId(accountId);
    setQuickModalOpen(true);
  };

  const handleUpdateQuota = (
    account: AccountConfig,
    scope: "short" | "weekly",
    remainingPct: number | null,
    options?: { clearHitLimit?: boolean },
  ) => {
    updateWindowQuota(account.id, scope, remainingPct, options);
    pushToast(buildQuotaUpdateToast({ account, scope, remainingPct, locale }));
  };

  const handleApplySmartBundle = (
    accountId: string,
    bundle: ParsedSmartQuotaPaste,
    forceHitLimit: boolean,
  ) => {
    applySmartQuotaBundle(accountId, bundle, { forceHitLimit, syncWeekly: true });
    const account = state.accounts.find((a) => a.id === accountId);
    pushToast(
      buildSmartBundleToast({ account, bundle, forceHitLimit, locale }),
    );
  };

  const relaySignal = evaluateRelaySignal(
    state.accounts,
    state.globalResets,
    effectiveNow,
  );
  // Keep Pocket mode distraction-free: surface relay strip only for actionable switches or full cooldowns.
  const pocketRelaySignal =
    relaySignal && relaySignal.kind !== "best" ? relaySignal : null;
  const relayNextUpId =
    relaySignal?.kind === "switch" ? relaySignal.recommended.account.id : null;

  const summaryParts: string[] = [];
  if (hydrated && state.accounts.length > 0) {
    let readyCount = 0;
    let activeCount = 0;
    let limitCount = 0;
    for (const account of state.accounts) {
      const derived = deriveAccountAvailability(account, undefined, effectiveNow);
      if (derived.status === "READY") readyCount += 1;
      else if (derived.status === "HIT_LIMIT") limitCount += 1;
      else activeCount += 1;
    }
    if (readyCount > 0) {
      summaryParts.push(`${readyCount} ${dict.pocket.summaryReadySuffix}`);
    }
    if (activeCount > 0) {
      summaryParts.push(`${activeCount} ${dict.pocket.summaryActiveSuffix}`);
    }
    if (limitCount > 0) {
      summaryParts.push(`${limitCount} ${dict.pocket.summaryLimitSuffix}`);
    }
  }

  const quickTargetAccount =
    state.accounts.find((a) => a.id === quickAccountId) ??
    state.accounts[0] ??
    null;

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-3 sm:px-4">
      <PocketHeader
        locale={locale}
        summaryText={summaryParts.length > 0 ? summaryParts.join(" · ") : null}
        isRefreshing={isRefreshing}
        onRefresh={() => {
          void handleRefresh();
        }}
        wakeLockActive={wakeLock.active}
        onToggleWakeLock={() => {
          void handleToggleWakeLock();
        }}
      />

      <main className="flex flex-1 flex-col gap-3 py-3">
        {!hydrated ? (
          <div aria-hidden="true" className="flex flex-col gap-3">
            <div className="nr-card h-44 animate-pulse bg-surface-muted" />
            <div className="nr-card h-44 animate-pulse bg-surface-muted" />
          </div>
        ) : state.accounts.length === 0 ? (
          <EmptyAccountsState
            dict={dict.accountsSection}
            onQuickAdd={handleQuickAdd}
          />
        ) : (
          <>
            <RelaySignalStrip
              signal={pocketRelaySignal}
              locale={locale}
              compact
              onStartAccount={handleOpenAndStart}
            />
            <ul role="list" className="flex list-none flex-col gap-3 p-0">
              {state.accounts.map((account) => (
                <li key={account.id}>
                  <PocketAccountCard
                    account={account}
                    globalResets={state.globalResets}
                    now={effectiveNow}
                    locale={locale}
                    isRelayNextUp={relayNextUpId === account.id}
                    onOpenAndStart={() => handleOpenAndStart(account)}
                    onHitLimit={() => handleHitLimit(account)}
                    onMarkFresh={() => handleMarkFresh(account)}
                    onSetTime={() => handleOpenQuickModal(account.id)}
                    onUpdateQuota={(scope, pct) =>
                      handleUpdateQuota(account, scope, pct)
                    }
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </main>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/65 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] text-xs text-ink-muted">
        <div className="flex items-center gap-1.5">
          <ThemeToggle label={dict.toggleTheme} />
          <button
            type="button"
            onClick={() => updatePreferences({ locale: nextLocale })}
            aria-label={`${locale.toUpperCase()} · Switch language to ${nextLocale.toUpperCase()}`}
            className="inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface-muted px-2 font-mono text-xs font-semibold text-ink-muted transition-colors hover:text-ink"
          >
            {locale.toUpperCase()}
          </button>
          <span className="pl-1 text-[11px]">{dict.pocket.footerNote}</span>
        </div>

        <Link
          href="/"
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold text-ink transition-colors hover:text-accent"
        >
          <span>{dict.pocket.fullView}</span>
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </footer>

      <QuickInputDialog
        key={`${quickAccountId ?? "none"}-${quickModalOpen ? "open" : "closed"}`}
        open={quickModalOpen}
        onClose={() => setQuickModalOpen(false)}
        locale={locale}
        now={effectiveNow}
        account={quickTargetAccount}
        onStartFromTime={(accId, startedAt, markHit, remainingPct) => {
          const result = startShortWindow(accId, startedAt, {
            syncWeekly: true,
            markHitLimit: markHit,
            remainingPct,
          });
          const acc = state.accounts.find((a) => a.id === accId);
          pushToast({
            variant: markHit || remainingPct === 0 ? "limit" : "ready",
            title: `${dict.toasts.resetUpdated}${acc ? ` · ${acc.label}` : ""}`,
            body: result
              ? `${dict.accountsSection.resetsAt} ${formatClockHHMM(result.resetsAt)}${
                  typeof remainingPct === "number"
                    ? ` · ${remainingPct}% ${dict.quota.leftSuffix}`
                    : ""
                }`
              : undefined,
          });
        }}
        onApplyPlatformReset={(accId, resetsAt, scope, markHit, remainingPct) => {
          applyPlatformReset(accId, resetsAt, {
            scope,
            markHitLimit: markHit,
            syncWeekly: true,
            remainingPct,
          });
          const acc = state.accounts.find((a) => a.id === accId);
          const formattedReset =
            scope === "weekly"
              ? formatWeekdayClock(resetsAt, locale)
              : formatClockHHMM(resetsAt);
          pushToast({
            variant: markHit || remainingPct === 0 ? "limit" : "ready",
            title: `${dict.toasts.resetUpdated}${acc ? ` · ${acc.label}` : ""}`,
            body: `${dict.accountsSection.resetsAt} ${formattedReset}${
              typeof remainingPct === "number"
                ? ` · ${remainingPct}% ${dict.quota.leftSuffix}`
                : ""
            }`,
          });
        }}
        onApplySmartBundle={handleApplySmartBundle}
        onUpdateQuota={(accId, scope, remainingPct, options) => {
          const acc = state.accounts.find((a) => a.id === accId);
          if (acc) {
            handleUpdateQuota(acc, scope, remainingPct, options);
          } else {
            updateWindowQuota(accId, scope, remainingPct, options);
          }
        }}
        onClearWeekly={(accId) => {
          clearWeeklyWindow(accId);
          pushToast({
            variant: "info",
            title: dict.toasts.weeklyCleared,
          });
        }}
      />

      <PocketPullConfirmDialog
        conflict={liveSync.pendingPocketPull}
        localAccountCount={state.accounts.length}
        locale={locale}
        onResolve={handleResolvePocketPull}
      />
    </div>
  );
}
