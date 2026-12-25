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
import { EmptyAccountsState } from "@/features/tracker/components/EmptyAccountsState";
import { LiveTabTitle } from "@/features/tracker/components/LiveTabTitle";
import { TrackerLiveBoard } from "@/features/tracker/components/TrackerLiveBoard";
import { TrackerModals } from "@/features/tracker/components/TrackerModals";
import { useAccountActions } from "@/features/tracker/hooks/use-account-actions";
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

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountConfig | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<AccountConfig | null>(null);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [quickAccountId, setQuickAccountId] = useState<string | null>(null);
  const [globalModalOpen, setGlobalModalOpen] = useState(false);
  const [bonusAccountId, setBonusAccountId] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncModalMounted, setSyncModalMounted] = useState(false);
  const [modalNow, setModalNow] = useState<Date>(() => new Date(state.updatedAt));
  const [providerFilter, setProviderFilter] = useState<ProviderId | "all">("all");
  const [viewMode, setViewMode] = useState<AccountsViewMode>("cards");
  const scrollRequestIdRef = useRef(0);

  const locale = state.preferences.locale;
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

  const handleJumpToSchedule = useCallback(
    (accountId?: string) => {
      if (accountId) selectAccount(accountId);
      scrollToSection("today-schedule", "today-schedule-heading");
    },
    [scrollToSection, selectAccount],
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
    accounts: state.accounts,
    locale,
    quickAddPreset,
    startShortWindow,
    applyPlatformReset,
    updateWindowQuota,
    applySmartQuotaBundle,
    markHitLimit,
    markFresh,
    clearWeeklyWindow,
    pushToast,
  });

  const selectedAccount =
    state.accounts.find((a) => a.id === state.selectedAccountId) ??
    state.accounts[0] ??
    null;

  const availableProviders: ProviderId[] = (
    ["claude", "chatgpt", "antigravity"] as const
  ).filter((provider) =>
    state.accounts.some((account) => account.provider === provider),
  );

  const bonusAccount = bonusAccountId
    ? (state.accounts.find((a) => a.id === bonusAccountId) ?? null)
    : null;

  const handleSaveAccount = (
    draft: AccountDraftInput,
    editingId: string | null,
  ) => {
    if (editingId) {
      updateAccount(editingId, draft);
      pushToast({
        variant: "ready",
        title: dict.toasts.accountUpdated,
        body: draft.label,
      });
    } else {
      // Another tab may have filled the last slot while the form was open.
      if (!actions.canAddAccount()) return;
      const created = addAccount(draft);
      pushToast({
        variant: "ready",
        title: dict.toasts.accountAdded,
        body: created.label,
      });
    }
  };

  const handleDelete = (account: AccountConfig) => {
    deleteAccount(account.id);
    pushToast({
      variant: "info",
      title: dict.toasts.accountDeleted,
      body: account.label,
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
      <LiveTabTitle
        accounts={state.accounts}
        selectedAccountId={state.selectedAccountId}
        globalResets={state.globalResets}
      />

      <SiteHeader
        locale={locale}
        onChangeLocale={(nextLocale) =>
          updatePreferences({ locale: nextLocale })
        }
        onOpenAddAccount={() => {
          if (!actions.canAddAccount()) return;
          setEditingAccount(null);
          setAccountModalOpen(true);
        }}
        syncStatus={liveSync.status}
        onOpenSync={() => {
          setSyncModalMounted(true);
          setSyncModalOpen(true);
        }}
      />

      <StorageNotice issue={storageIssue} locale={locale} onResolve={resolveStorage} />

      <main className="mt-7 flex flex-1 flex-col gap-8">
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
        ) : state.accounts.length === 0 ? (
          <>
            <EmptyAccountsState dict={dict.accountsSection} onQuickAdd={actions.handleQuickAdd} />
            <SayHiPlanner
              accounts={state.accounts}
              globalResets={state.globalResets}
              savedPlans={state.sayHiPlans}
              fallbackNow={state.updatedAt}
              locale={locale}
              onSavePlan={saveSayHiPlan}
              onDeletePlan={deleteSayHiPlan}
              onPruneExpiredPlans={pruneExpiredSayHiPlans}
              onStartAccount={actions.handleOpenAndStart}
              onDownloadedIcs={() =>
                pushToast({ variant: "ready", title: dict.reminders.icsDownloaded })
              }
            />
          </>
        ) : (
          <>
            <SayHiPlanner
              accounts={state.accounts}
              globalResets={state.globalResets}
              savedPlans={state.sayHiPlans}
              fallbackNow={state.updatedAt}
              locale={locale}
              onSavePlan={saveSayHiPlan}
              onDeletePlan={deleteSayHiPlan}
              onPruneExpiredPlans={pruneExpiredSayHiPlans}
              onStartAccount={actions.handleOpenAndStart}
              onDownloadedIcs={() =>
                pushToast({ variant: "ready", title: dict.reminders.icsDownloaded })
              }
            />
            <TrackerLiveBoard
              state={state}
              locale={locale}
              selectedAccount={selectedAccount}
              providerFilter={providerFilter}
              viewMode={viewMode}
              alertsEnabled={alerts.alertsEnabled}
              alertsInBackground={alerts.backgroundActive}
              onToggleAlerts={() => {
                void alerts.handleToggle();
              }}
              onChangeProviderFilter={setProviderFilter}
              onChangeViewMode={setViewMode}
              onSelectAccount={selectAccount}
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
              onChangeSleepTime={(sleepTime) => updatePreferences({ sleepTime })}
            />
          </>
        )}
      </main>

      <SiteFooter locale={locale} />

      <TrackerModals
        state={state}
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
        onAddGlobalReset={addGlobalReset}
        onDeleteGlobalReset={deleteGlobalReset}
        onCloseBonusModal={() => setBonusAccountId(null)}
        onAddBonusReset={addAccountBonusReset}
        onMarkBonusUsed={markBonusResetUsed}
        onDeleteBonusReset={deleteAccountBonusReset}
        onCloseSyncModal={() => setSyncModalOpen(false)}
        onReplaceState={replaceState}
      />
    </div>
  );
}
