"use client";

import { useCallback, useRef, useState } from "react";
import { StorageNotice } from "@/components/ui/StorageNotice";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { useToast } from "@/components/ui/ToastProvider";
import type { AccountConfig, ProviderId } from "@/features/accounts/types";
import { SayHiPlanner } from "@/features/planner/components/SayHiPlanner";
import { useAlertsToggle } from "@/features/push/hooks/use-alerts-toggle";
import type { AccountsViewMode } from "@/features/tracker/components/AccountsToolbar";
import { DemoModeBanner } from "@/features/tracker/components/DemoModeBanner";
import { EmptyAccountsState } from "@/features/tracker/components/EmptyAccountsState";
import { LiveTabTitle } from "@/features/tracker/components/LiveTabTitle";
import { TrackerLiveBoard } from "@/features/tracker/components/TrackerLiveBoard";
import { TrackerModals } from "@/features/tracker/components/TrackerModals";
import { useAccountActions } from "@/features/tracker/hooks/use-account-actions";
import { useDemoSandbox } from "@/hooks/use-demo-sandbox";
import { useLiveSync } from "@/hooks/use-live-sync";
import {
  useNextResetState,
  type AccountDraftInput,
} from "@/hooks/use-nextreset-state";
import { getDictionary } from "@/lib/i18n";

/**
 * Main tracker page shell coordinating app state, Live Sync, alerts, and modals
 * while isolating 1-second timer updates inside `TrackerLiveBoard`.
 */
export function TrackerPageView() {
  const {
    state,
    hydrated,
    storageIssue,
    resolveStorage,
    replaceState,
    addAccount,
    quickAddPreset,
    updateAccount,
    deleteAccount,
    selectAccount,
    startShortWindow,
    applyPlatformReset,
    updateWindowQuota,
    applySmartQuotaBundle,
    markHitLimit,
    markFresh,
    clearWeeklyWindow,
    updatePreferences,
    addGlobalReset,
    deleteGlobalReset,
    addAccountBonusReset,
    markBonusResetUsed,
    deleteAccountBonusReset,
    saveSayHiPlan,
    deleteSayHiPlan,
    pruneExpiredSayHiPlans,
  } = useNextResetState();

  const { pushToast } = useToast();
  const demo = useDemoSandbox({
    hydrated,
    initialLocale: state.preferences.locale,
  });
  const activeState = demo.demoState ?? state;
  const controller = demo.isDemoMode
    ? demo
    : {
        addAccount,
        quickAddPreset,
        updateAccount,
        deleteAccount,
        selectAccount,
        startShortWindow,
        applyPlatformReset,
        updateWindowQuota,
        applySmartQuotaBundle,
        markHitLimit,
        markFresh,
        clearWeeklyWindow,
        updatePreferences,
        addGlobalReset,
        deleteGlobalReset,
        addAccountBonusReset,
        markBonusResetUsed,
        deleteAccountBonusReset,
        saveSayHiPlan,
        deleteSayHiPlan,
        pruneExpiredSayHiPlans,
      };

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountConfig | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<AccountConfig | null>(null);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [quickAccountId, setQuickAccountId] = useState<string | null>(null);
  const [globalModalOpen, setGlobalModalOpen] = useState(false);
  const [bonusAccountId, setBonusAccountId] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncModalMounted, setSyncModalMounted] = useState(false);
  const [modalNow, setModalNow] = useState<Date>(() => new Date(activeState.updatedAt));
  const [providerFilter, setProviderFilter] = useState<ProviderId | "all">("all");
  const [viewMode, setViewMode] = useState<AccountsViewMode>("cards");
  const scrollRequestIdRef = useRef(0);

  const locale = activeState.preferences.locale;
  const dict = getDictionary(locale);

  const scrollToSection = useCallback((sectionId: string, headingId: string) => {
    const target = document.getElementById(sectionId);
    if (!target) return;
    const requestId = ++scrollRequestIdRef.current;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    target.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
    requestAnimationFrame(() => {
      if (requestId !== scrollRequestIdRef.current) return;
      document.getElementById(headingId)?.focus({ preventScroll: true });
    });
  }, []);

  const activeSelectAccount = demo.isDemoMode ? demo.selectAccount : selectAccount;

  const handleJumpToSchedule = useCallback(
    (accountId?: string) => {
      if (accountId) activeSelectAccount(accountId);
      scrollToSection("today-schedule", "today-schedule-heading");
    },
    [activeSelectAccount, scrollToSection],
  );

  const handleJumpToAccounts = useCallback(() => {
    scrollToSection("accounts-section", "accounts-heading");
  }, [scrollToSection]);

  const handleRemoteSyncUpdate = useCallback(() => {
    pushToast({ variant: "info", title: dict.toasts.syncUpdatedFromOtherDevice });
  }, [dict.toasts.syncUpdatedFromOtherDevice, pushToast]);

  const handlePairedFromLink = useCallback(() => {
    pushToast({ variant: "ready", title: dict.toasts.syncJoined });
  }, [dict.toasts.syncJoined, pushToast]);

  const handleSyncConflict = useCallback(() => {
    setSyncModalMounted(true);
    setSyncModalOpen(true);
  }, []);

  const liveSync = useLiveSync({
    state,
    hydrated: hydrated && !storageIssue,
    replaceState,
    onRemoteUpdate: handleRemoteSyncUpdate,
    onPairedFromLink: handlePairedFromLink,
    onConflictDetected: handleSyncConflict,
  });

  const alerts = useAlertsToggle({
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

  const selectedAccount =
    activeState.accounts.find((a) => a.id === activeState.selectedAccountId) ??
    activeState.accounts[0] ??
    null;

  const availableProviders: ProviderId[] = (
    ["claude", "chatgpt", "antigravity"] as const
  ).filter((provider) =>
    activeState.accounts.some((account) => account.provider === provider),
  );

  const bonusAccount = bonusAccountId
    ? (activeState.accounts.find((a) => a.id === bonusAccountId) ?? null)
    : null;

  const handleSaveAccount = (
    draft: AccountDraftInput,
    editingId: string | null,
  ) => {
    if (editingId) {
      controller.updateAccount(editingId, draft);
      pushToast({
        variant: "ready",
        title: dict.toasts.accountUpdated,
        body: draft.label,
      });
    } else {
      // Another tab may have filled the last slot while the form was open.
      if (!actions.canAddAccount()) return;
      const created = controller.addAccount(draft);
      pushToast({
        variant: "ready",
        title: dict.toasts.accountAdded,
        body: created.label,
      });
    }
  };

  const handleDelete = (account: AccountConfig) => {
    controller.deleteAccount(account.id);
    pushToast({
      variant: "info",
      title: dict.toasts.accountDeleted,
      body: account.label,
    });
  };

  const handleTryDemo = () => {
    demo.enterDemo(locale);
    pushToast({
      variant: "info",
      title: dict.demo.startedToast,
      body: dict.demo.startedToastBody,
    });
  };

  const handleResetDemo = () => {
    demo.resetDemo();
    pushToast({ variant: "info", title: dict.demo.resetToast });
  };

  const handleExitDemo = () => {
    demo.exitDemo();
    setProviderFilter("all");
    pushToast({ variant: "info", title: dict.demo.exitedToast });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
      <LiveTabTitle
        accounts={activeState.accounts}
        selectedAccountId={activeState.selectedAccountId}
        globalResets={activeState.globalResets}
      />

      <SiteHeader
        locale={locale}
        onChangeLocale={(nextLocale) =>
          controller.updatePreferences({ locale: nextLocale })
        }
        onOpenAddAccount={() => {
          if (!actions.canAddAccount()) return;
          setEditingAccount(null);
          setAccountModalOpen(true);
        }}
        syncStatus={liveSync.status}
        pocketHref={demo.isDemoMode ? "/pocket?demo=1" : "/pocket"}
        onOpenSync={() => {
          if (demo.isDemoMode) {
            pushToast({ variant: "info", title: dict.demo.syncUnavailableInDemo });
            return;
          }
          setSyncModalMounted(true);
          setSyncModalOpen(true);
        }}
      />

      <StorageNotice issue={storageIssue} locale={locale} onResolve={resolveStorage} />

      <main className="mt-7 flex flex-1 flex-col gap-8">
        {demo.isDemoMode ? (
          <DemoModeBanner
            locale={locale}
            hasRealAccounts={state.accounts.length > 0}
            onResetDemo={handleResetDemo}
            onExitDemo={handleExitDemo}
          />
        ) : null}

        {!hydrated ? (
          <div
            aria-busy="true"
            className="nr-card flex min-h-56 flex-col justify-center gap-3 p-6"
          >
            <div className="h-5 w-40 animate-pulse rounded-md bg-surface-muted" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="h-36 animate-pulse rounded-lg bg-surface-muted" />
              <div className="h-36 animate-pulse rounded-lg bg-surface-muted" />
            </div>
          </div>
        ) : activeState.accounts.length === 0 ? (
          <>
            <EmptyAccountsState
              dict={dict.accountsSection}
              demoDict={dict.demo}
              onQuickAdd={actions.handleQuickAdd}
              onTryDemo={demo.isDemoMode ? undefined : handleTryDemo}
            />
            <SayHiPlanner
              accounts={activeState.accounts}
              globalResets={activeState.globalResets}
              savedPlans={activeState.sayHiPlans}
              fallbackNow={activeState.updatedAt}
              locale={locale}
              onSavePlan={controller.saveSayHiPlan}
              onDeletePlan={controller.deleteSayHiPlan}
              onPruneExpiredPlans={controller.pruneExpiredSayHiPlans}
              onStartAccount={actions.handleOpenAndStart}
              onDownloadedIcs={() =>
                pushToast({ variant: "ready", title: dict.reminders.icsDownloaded })
              }
            />
          </>
        ) : (
          <>
            <SayHiPlanner
              accounts={activeState.accounts}
              globalResets={activeState.globalResets}
              savedPlans={activeState.sayHiPlans}
              fallbackNow={activeState.updatedAt}
              locale={locale}
              onSavePlan={controller.saveSayHiPlan}
              onDeletePlan={controller.deleteSayHiPlan}
              onPruneExpiredPlans={controller.pruneExpiredSayHiPlans}
              onStartAccount={actions.handleOpenAndStart}
              onDownloadedIcs={() =>
                pushToast({ variant: "ready", title: dict.reminders.icsDownloaded })
              }
            />
            <TrackerLiveBoard
              state={activeState}
              locale={locale}
              selectedAccount={selectedAccount}
              providerFilter={providerFilter}
              viewMode={viewMode}
              alertsEnabled={demo.isDemoMode ? false : alerts.alertsEnabled}
              alertsInBackground={demo.isDemoMode ? false : alerts.backgroundActive}
              onToggleAlerts={() => {
                if (demo.isDemoMode) {
                  pushToast({ variant: "info", title: dict.demo.alertsUnavailableInDemo });
                  return;
                }
                void alerts.handleToggle();
              }}
              onChangeProviderFilter={setProviderFilter}
              onChangeViewMode={setViewMode}
              onSelectAccount={controller.selectAccount}
              onJumpToSchedule={handleJumpToSchedule}
              onJumpToAccounts={handleJumpToAccounts}
              onOpenAndStart={actions.handleOpenAndStart}
              onHitLimit={actions.handleHitLimit}
              onMarkFresh={actions.handleMarkFresh}
              onOpenQuickModal={(accountId) => {
                setModalNow(new Date());
                setQuickAccountId(accountId);
                setQuickModalOpen(true);
              }}
              onUpdateQuota={actions.handleUpdateQuota}
              onOpenGlobalModal={() => {
                setModalNow(new Date());
                setGlobalModalOpen(true);
              }}
              onOpenBonusModal={(accountId) => {
                setModalNow(new Date());
                setBonusAccountId(accountId);
              }}
              onDownloadedIcs={() =>
                pushToast({ variant: "ready", title: dict.reminders.icsDownloaded })
              }
              onEditAccount={(account) => {
                setEditingAccount(account);
                setAccountModalOpen(true);
              }}
              onDeleteAccount={setDeletingAccount}
              onChangeSleepTime={(sleepTime) =>
                controller.updatePreferences({ sleepTime })
              }
            />
          </>
        )}
      </main>

      <SiteFooter locale={locale} />

      <TrackerModals
        state={activeState}
        locale={locale}
        modalNow={modalNow}
        selectedAccount={selectedAccount}
        availableProviders={availableProviders}
        accountModalOpen={accountModalOpen}
        editingAccount={editingAccount}
        deletingAccount={deletingAccount}
        quickModalOpen={quickModalOpen}
        quickAccountId={quickAccountId}
        globalModalOpen={globalModalOpen}
        bonusAccount={bonusAccount}
        syncModalOpen={syncModalOpen}
        syncModalMounted={syncModalMounted}
        liveSync={liveSync}
        pushToast={pushToast}
        onCloseAccountModal={() => setAccountModalOpen(false)}
        onSaveAccount={handleSaveAccount}
        onCloseDeleteModal={() => setDeletingAccount(null)}
        onConfirmDelete={handleDelete}
        onCloseQuickModal={() => setQuickModalOpen(false)}
        onStartFromTime={actions.handleStartFromTime}
        onApplyPlatformReset={actions.handleApplyPlatformReset}
        onApplySmartBundle={actions.handleApplySmartBundle}
        onUpdateQuotaById={actions.handleUpdateQuotaById}
        onClearWeekly={actions.handleClearWeekly}
        onCloseGlobalModal={() => setGlobalModalOpen(false)}
        onAddGlobalReset={controller.addGlobalReset}
        onDeleteGlobalReset={controller.deleteGlobalReset}
        onCloseBonusModal={() => setBonusAccountId(null)}
        onAddBonusReset={controller.addAccountBonusReset}
        onMarkBonusUsed={controller.markBonusResetUsed}
        onDeleteBonusReset={controller.deleteAccountBonusReset}
        onCloseSyncModal={() => setSyncModalOpen(false)}
        onReplaceState={replaceState}
      />
    </div>
  );
}
