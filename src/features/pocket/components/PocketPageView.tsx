"use client";

import { QuickInputDialog } from "@/features/tracker/components/DeferredDialogs";

import { StorageNotice } from "@/components/ui/StorageNotice";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useToast } from "@/components/ui/ToastProvider";
import { PocketLiveContent } from "@/features/pocket/components/PocketLiveContent";
import { PocketPullConfirmDialog } from "@/features/pocket/components/PocketPullConfirmDialog";
import { useWakeLock } from "@/features/pocket/hooks/use-wake-lock";
import { useAlertsToggle } from "@/features/push/hooks/use-alerts-toggle";
import { LiveTabTitle } from "@/features/tracker/components/LiveTabTitle";
import { useAccountActions } from "@/features/tracker/hooks/use-account-actions";
import { useDemoSandbox } from "@/hooks/use-demo-sandbox";
import { useLiveSync } from "@/hooks/use-live-sync";
import { useNextResetState } from "@/hooks/use-nextreset-state";
import { getDictionary, type Locale } from "@/lib/i18n";

/**
 * Mobile-first Quick Mode shell for `/pocket`. Isolates 1-second timer updates
 * inside `PocketLiveContent` while sharing account action logic with `/`.
 */
export function PocketPageView() {
  const {
    state,
    hydrated,
    replaceState,
    reloadFromStorage,
    storageIssue,
    resolveStorage,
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

  const { pushToast } = useToast();
  const wakeLock = useWakeLock();
  const demo = useDemoSandbox({
    hydrated,
    initialLocale: state.preferences.locale,
  });
  const activeState = demo.demoState ?? state;
  const controller = demo.isDemoMode
    ? demo
    : {
        quickAddPreset,
        startShortWindow,
        applyPlatformReset,
        updateWindowQuota,
        applySmartQuotaBundle,
        markHitLimit,
        markFresh,
        clearWeeklyWindow,
        updatePreferences,
      };

  const [quickAccountId, setQuickAccountId] = useState<string | null>(null);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [modalNow, setModalNow] = useState<Date>(() => new Date(activeState.updatedAt));
  const [isRefreshing, setIsRefreshing] = useState(false);

  const locale = activeState.preferences.locale;
  const dict = getDictionary(locale);
  const nextLocale: Locale = locale === "en" ? "id" : "en";

  const handleRemoteSyncUpdate = useCallback(() => {
    pushToast({ variant: "info", title: dict.toasts.syncUpdatedFromOtherDevice });
  }, [dict.toasts.syncUpdatedFromOtherDevice, pushToast]);

  const liveSync = useLiveSync({
    state,
    hydrated: hydrated && !storageIssue,
    replaceState,
    onRemoteUpdate: handleRemoteSyncUpdate,
  });

  // Keep background Web Push schedules, IndexedDB label mirror, and in-tab alerts
  // synchronized when timers are started or edited directly from `/pocket`.
  useAlertsToggle({
    state,
    hydrated: hydrated && !storageIssue,
    session: liveSync.session,
    pushToast,
  });

  const actions = useAccountActions({
    accounts: activeState.accounts,
    locale,
    quickAddPreset: controller.quickAddPreset,
    startShortWindow: controller.startShortWindow,
    applyPlatformReset: controller.applyPlatformReset,
    updateWindowQuota: controller.updateWindowQuota,
    applySmartQuotaBundle: controller.applySmartQuotaBundle,
    markHitLimit: controller.markHitLimit,
    markFresh: controller.markFresh,
    clearWeeklyWindow: controller.clearWeeklyWindow,
    pushToast,
  });

  const handleRefresh = async () => {
    if (demo.isDemoMode) {
      demo.resetDemo();
      pushToast({ variant: "info", title: dict.demo.resetToast });
      return;
    }
    if (isRefreshing || storageIssue) return;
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
        if (!reloadFromStorage()) return;
        pushToast({ variant: "info", title: dict.pocket.refreshLocalToast });
      } else if (outcome === "offline") {
        if (!reloadFromStorage()) return;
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

  const quickTargetAccount =
    activeState.accounts.find((a) => a.id === quickAccountId) ??
    activeState.accounts[0] ??
    null;

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-3 sm:px-4">
      <LiveTabTitle
        accounts={activeState.accounts}
        selectedAccountId={activeState.selectedAccountId}
        globalResets={activeState.globalResets}
      />

      <StorageNotice issue={storageIssue} locale={locale} onResolve={resolveStorage} />
      <PocketLiveContent
        state={activeState}
        hydrated={hydrated}
        locale={locale}
        isDemoMode={demo.isDemoMode}
        hasRealAccounts={state.accounts.length > 0}
        isRefreshing={isRefreshing}
        wakeLockActive={wakeLock.active}
        onRefresh={() => {
          void handleRefresh();
        }}
        onToggleWakeLock={() => {
          void handleToggleWakeLock();
        }}
        onQuickAdd={actions.handleQuickAdd}
        onTryDemo={() => {
          demo.enterDemo(locale);
          pushToast({
            variant: "info",
            title: dict.demo.startedToast,
            body: dict.demo.startedToastBody,
          });
        }}
        onResetDemo={() => {
          demo.resetDemo();
          pushToast({ variant: "info", title: dict.demo.resetToast });
        }}
        onExitDemo={() => {
          demo.exitDemo();
          pushToast({ variant: "info", title: dict.demo.exitedToast });
        }}
        onOpenAndStart={actions.handleOpenAndStart}
        onHitLimit={actions.handleHitLimit}
        onMarkFresh={actions.handleMarkFresh}
        onOpenQuickModal={(accountId) => {
          setModalNow(new Date());
          setQuickAccountId(accountId);
          setQuickModalOpen(true);
        }}
        onUpdateQuota={actions.handleUpdateQuota}
        onDownloadedIcs={() =>
          pushToast({ variant: "ready", title: dict.reminders.icsDownloaded })
        }
      />

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/65 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] text-xs text-ink-muted">
        <div className="flex items-center gap-1.5">
          <ThemeToggle label={dict.toggleTheme} />
          <button
            type="button"
            onClick={() => controller.updatePreferences({ locale: nextLocale })}
            aria-label={locale === "id" ? "ID · Ganti bahasa ke Inggris" : "EN · Switch to Indonesian"}
            className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface-muted px-2 font-mono text-xs font-semibold text-ink-muted transition-colors hover:text-ink"
          >
            {locale.toUpperCase()}
          </button>
          <span className="pl-1 text-[11px]">{dict.pocket.footerNote}</span>
        </div>

        <Link
          href={demo.isDemoMode ? "/?demo=1" : "/"}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold text-ink transition-colors hover:text-accent"
        >
          <span>{dict.pocket.fullView}</span>
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </footer>

      {quickModalOpen && (
        <QuickInputDialog
          key={`${quickAccountId ?? "none"}-${quickModalOpen ? "open" : "closed"}`}
          open={quickModalOpen}
          onClose={() => setQuickModalOpen(false)}
          locale={locale}
          now={modalNow}
          account={quickTargetAccount}
          onStartFromTime={actions.handleStartFromTime}
          onApplyPlatformReset={actions.handleApplyPlatformReset}
          onApplySmartBundle={actions.handleApplySmartBundle}
          onUpdateQuota={actions.handleUpdateQuotaById}
          onClearWeekly={actions.handleClearWeekly}
        />
      )}

      <PocketPullConfirmDialog
        conflict={liveSync.pendingPocketPull}
        localAccountCount={state.accounts.length}
        locale={locale}
        onResolve={handleResolvePocketPull}
      />
    </div>
  );
}
