"use client";

import { useCallback, useRef, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { AccountFormModal } from "@/features/accounts/components/AccountFormModal";
import { DeleteAccountDialog } from "@/features/accounts/components/DeleteAccountDialog";
import type { AccountConfig, ProviderId } from "@/features/accounts/types";
import { LiveSyncModal } from "@/features/sync/components/LiveSyncModal";
import { AccountBonusResetModal } from "@/features/tracker/components/AccountBonusResetModal";
import { AccountCard } from "@/features/tracker/components/AccountCard";
import {
  AccountsToolbar,
  type AccountsViewMode,
} from "@/features/tracker/components/AccountsToolbar";
import { CompactAccountRow } from "@/features/tracker/components/CompactAccountRow";
import { DayResetChain } from "@/features/tracker/components/DayResetChain";
import { EmptyAccountsState } from "@/features/tracker/components/EmptyAccountsState";
import { GlobalResetModal } from "@/features/tracker/components/GlobalResetModal";
import { GlobalResetStrip } from "@/features/tracker/components/GlobalResetStrip";
import { QuickInputDialog } from "@/features/tracker/components/QuickInputDialog";
import { RelaySignalStrip } from "@/features/tracker/components/RelaySignalStrip";
import { getUpcomingGlobalResets } from "@/features/tracker/engine/effective-reset";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import { evaluateRelaySignal } from "@/features/tracker/engine/relay-signal";
import {
  buildQuotaUpdateToast,
  buildSmartBundleToast,
} from "@/features/tracker/utils/quota-toast";
import { useBrowserNotifications } from "@/features/tracker/hooks/use-browser-notifications";
import { useDynamicTabTitle } from "@/features/tracker/hooks/use-dynamic-tab-title";
import { useLiveClock } from "@/features/tracker/hooks/use-live-clock";
import { useLiveSync } from "@/hooks/use-live-sync";
import {
  useNextResetState,
  type AccountDraftInput,
} from "@/hooks/use-nextreset-state";
import { getDictionary } from "@/lib/i18n";
import { formatClockHHMM, formatWeekdayClock } from "@/lib/time/format";

/**
 * Main tracker view coordinating multi-account cards, the full-day reset chain,
 * quick time input, and account management modals.
 */
export function TrackerPageView() {
  const {
    state,
    hydrated,
    recoveredFromCorruption,
    dismissCorruptionBanner,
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
  } = useNextResetState();

  const now = useLiveClock(1000);
  const { pushToast } = useToast();

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountConfig | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<AccountConfig | null>(
    null,
  );
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [quickAccountId, setQuickAccountId] = useState<string | null>(null);
  const [globalModalOpen, setGlobalModalOpen] = useState(false);
  const [bonusAccountId, setBonusAccountId] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [providerFilter, setProviderFilter] = useState<ProviderId | "all">("all");
  const [viewMode, setViewMode] = useState<AccountsViewMode>("cards");
  const scrollRequestIdRef = useRef(0);

  const locale = state.preferences.locale;
  const dict = getDictionary(locale);

  const scrollToSection = useCallback(async (sectionId: string, headingId: string) => {
    const target = document.getElementById(sectionId);
    if (!target) return;
    const requestId = ++scrollRequestIdRef.current;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    await target.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
    if (requestId !== scrollRequestIdRef.current) return;
    document.getElementById(headingId)?.focus({ preventScroll: true });
  }, []);

  const handleJumpToSchedule = useCallback(
    (accountId?: string) => {
      if (accountId) {
        selectAccount(accountId);
      }
      void scrollToSection("today-schedule", "today-schedule-heading");
    },
    [scrollToSection, selectAccount],
  );

  const handleJumpToAccounts = useCallback(() => {
    void scrollToSection("accounts-section", "accounts-heading");
  }, [scrollToSection]);

  const handleRemoteSyncUpdate = useCallback(() => {
    pushToast({
      variant: "info",
      title: dict.toasts.syncUpdatedFromOtherDevice,
    });
  }, [dict.toasts.syncUpdatedFromOtherDevice, pushToast]);

  const handlePairedFromLink = useCallback(() => {
    pushToast({
      variant: "ready",
      title: dict.toasts.syncJoined,
    });
  }, [dict.toasts.syncJoined, pushToast]);

  const handleSyncConflict = useCallback(() => {
    setSyncModalOpen(true);
  }, []);

  const liveSync = useLiveSync({
    state,
    hydrated,
    replaceState,
    onRemoteUpdate: handleRemoteSyncUpdate,
    onPairedFromLink: handlePairedFromLink,
    onConflictDetected: handleSyncConflict,
  });

  useDynamicTabTitle(state.accounts, state.selectedAccountId, now);
  const { enabled: notificationsEnabled, toggleNotifications } =
    useBrowserNotifications(state.accounts, now, locale);

  const selectedAccount =
    state.accounts.find((a) => a.id === state.selectedAccountId) ??
    state.accounts[0] ??
    null;

  const handleOpenAdd = () => {
    setEditingAccount(null);
    setAccountModalOpen(true);
  };

  const handleOpenEdit = (account: AccountConfig) => {
    setEditingAccount(account);
    setAccountModalOpen(true);
  };

  const handleQuickAdd = (provider: ProviderId) => {
    const created = quickAddPreset(provider);
    pushToast({
      variant: "ready",
      title: dict.toasts.accountAdded,
      body: created.label,
    });
  };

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
      const created = addAccount(draft);
      pushToast({
        variant: "ready",
        title: dict.toasts.accountAdded,
        body: created.label,
      });
    }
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

  const handleDelete = (account: AccountConfig) => {
    deleteAccount(account.id);
    pushToast({
      variant: "info",
      title: dict.toasts.accountDeleted,
      body: account.label,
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

  const handleToggleNotifications = async () => {
    const outcome = await toggleNotifications();
    if (outcome === "enabled") {
      pushToast({ variant: "ready", title: dict.reminders.notifEnabledToast });
    } else if (outcome === "disabled") {
      pushToast({ variant: "info", title: dict.reminders.notifDisabledToast });
    } else if (outcome === "denied") {
      pushToast({ variant: "limit", title: dict.reminders.notifDeniedToast });
    } else {
      pushToast({
        variant: "info",
        title: dict.reminders.notifUnsupportedToast,
      });
    }
  };

  const handleDownloadedIcs = () => {
    pushToast({ variant: "ready", title: dict.reminders.icsDownloaded });
  };

  const effectiveNow = now ?? new Date(state.updatedAt);
  const availableProviders: ProviderId[] = (
    ["claude", "chatgpt", "antigravity"] as const
  ).filter((provider) =>
    state.accounts.some((account) => account.provider === provider),
  );
  const upcomingGlobalResets = getUpcomingGlobalResets(
    state.globalResets,
    effectiveNow,
  );
  const relaySignal = evaluateRelaySignal(
    state.accounts,
    state.globalResets,
    effectiveNow,
    selectedAccount?.id ?? null,
  );
  const relayNextUpId =
    relaySignal?.kind === "switch" ? relaySignal.recommended.account.id : null;
  const bonusAccount = bonusAccountId
    ? (state.accounts.find((a) => a.id === bonusAccountId) ?? null)
    : null;
  const filteredAccounts =
    providerFilter === "all"
      ? state.accounts
      : state.accounts.filter((acc) => acc.provider === providerFilter);
  const visibleAccounts =
    filteredAccounts.length > 0 ? filteredAccounts : state.accounts;
  const effectiveViewMode: AccountsViewMode =
    state.accounts.length >= 3 ? viewMode : "cards";

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
      <SiteHeader
        locale={locale}
        onChangeLocale={(nextLocale) => updatePreferences({ locale: nextLocale })}
        onOpenAddAccount={handleOpenAdd}
        syncStatus={liveSync.status}
        onOpenSync={() => setSyncModalOpen(true)}
      />

      {recoveredFromCorruption ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-status-limit/45 bg-status-limit/12 px-4 py-3 text-sm text-ink">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className="size-4 shrink-0 text-status-limit"
              aria-hidden="true"
            />
            <span>{dict.corruptStorageBanner}</span>
          </div>
          <button
            type="button"
            onClick={dismissCorruptionBanner}
            aria-label={dict.accountModal.close}
            className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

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
          <EmptyAccountsState
            dict={dict.accountsSection}
            onQuickAdd={handleQuickAdd}
          />
        ) : (
          <>
            <section id="accounts-section" className="flex scroll-mt-4 flex-col gap-3">
              <AccountsToolbar
                accounts={state.accounts}
                locale={locale}
                providerFilter={filteredAccounts.length > 0 ? providerFilter : "all"}
                viewMode={effectiveViewMode}
                upcomingGlobalCount={upcomingGlobalResets.length}
                notificationsEnabled={notificationsEnabled}
                onOpenGlobalResets={() => setGlobalModalOpen(true)}
                onToggleNotifications={() => {
                  void handleToggleNotifications();
                }}
                onChangeProviderFilter={setProviderFilter}
                onChangeViewMode={setViewMode}
                onJumpToSchedule={() => handleJumpToSchedule()}
              />

              <GlobalResetStrip
                globalResets={state.globalResets}
                now={effectiveNow}
                locale={locale}
                onManage={() => setGlobalModalOpen(true)}
              />

              <RelaySignalStrip
                signal={relaySignal}
                locale={locale}
                selectedAccountId={selectedAccount?.id ?? null}
                onStartAccount={handleOpenAndStart}
                onSelectAccount={selectAccount}
              />

              {effectiveViewMode === "compact" ? (
                <div className="flex flex-col gap-2.5">
                  {visibleAccounts.map((account) => (
                    <CompactAccountRow
                      key={account.id}
                      account={account}
                      globalResets={state.globalResets}
                      now={effectiveNow}
                      locale={locale}
                      isSelected={selectedAccount?.id === account.id}
                      isRelayNextUp={relayNextUpId === account.id}
                      onSelect={() => selectAccount(account.id)}
                      onJumpToSchedule={() => handleJumpToSchedule(account.id)}
                      onOpenAndStart={() => handleOpenAndStart(account)}
                      onHitLimit={() => handleHitLimit(account)}
                      onMarkFresh={() => handleMarkFresh(account)}
                      onSetTime={() => handleOpenQuickModal(account.id)}
                      onUpdateQuota={(scope, pct) =>
                        handleUpdateQuota(account, scope, pct)
                      }
                      onManageBonusResets={() => setBonusAccountId(account.id)}
                      onEdit={() => handleOpenEdit(account)}
                      onDelete={() => setDeletingAccount(account)}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {visibleAccounts.map((account) => (
                    <AccountCard
                      key={account.id}
                      account={account}
                      globalResets={state.globalResets}
                      now={effectiveNow}
                      locale={locale}
                      isSelected={selectedAccount?.id === account.id}
                      isRelayNextUp={relayNextUpId === account.id}
                      hasMultipleAccounts={state.accounts.length > 1}
                      onSelect={() => selectAccount(account.id)}
                      onJumpToSchedule={() => handleJumpToSchedule(account.id)}
                      onOpenAndStart={() => handleOpenAndStart(account)}
                      onHitLimit={() => handleHitLimit(account)}
                      onMarkFresh={() => handleMarkFresh(account)}
                      onSetTime={() => handleOpenQuickModal(account.id)}
                      onUpdateQuota={(scope, pct) =>
                        handleUpdateQuota(account, scope, pct)
                      }
                      onManageBonusResets={() => setBonusAccountId(account.id)}
                      onManageGlobalResets={() => setGlobalModalOpen(true)}
                      onDownloadedIcs={handleDownloadedIcs}
                      onEdit={() => handleOpenEdit(account)}
                      onDelete={() => setDeletingAccount(account)}
                    />
                  ))}
                </div>
              )}
            </section>

            {selectedAccount ? (
              <DayResetChain
                account={selectedAccount}
                accounts={state.accounts}
                globalResets={state.globalResets}
                preferences={state.preferences}
                now={effectiveNow}
                locale={locale}
                onSelectAccount={selectAccount}
                onChangeSleepTime={(sleepTime) =>
                  updatePreferences({ sleepTime })
                }
                onManageGlobalResets={() => setGlobalModalOpen(true)}
                onManageBonusResets={() => setBonusAccountId(selectedAccount.id)}
                onJumpToAccounts={handleJumpToAccounts}
              />
            ) : null}
          </>
        )}
      </main>

      <SiteFooter locale={locale} />

      <AccountFormModal
        key={editingAccount?.id ?? (accountModalOpen ? "new-open" : "closed")}
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        locale={locale}
        editingAccount={editingAccount}
        onSave={handleSaveAccount}
      />

      <QuickInputDialog
        key={`${quickAccountId ?? "none"}-${quickModalOpen ? "open" : "closed"}`}
        open={quickModalOpen}
        onClose={() => setQuickModalOpen(false)}
        locale={locale}
        now={effectiveNow}
        account={
          state.accounts.find((a) => a.id === quickAccountId) ?? selectedAccount
        }
        onStartFromTime={(accId, startedAt, markHitLimit, remainingPct) => {
          const result = startShortWindow(accId, startedAt, {
            syncWeekly: true,
            markHitLimit,
            remainingPct,
          });
          const acc = state.accounts.find((a) => a.id === accId);
          pushToast({
            variant: markHitLimit || remainingPct === 0 ? "limit" : "ready",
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
        onApplyPlatformReset={(
          accId,
          resetsAt,
          scope,
          markHitLimit,
          remainingPct,
        ) => {
          applyPlatformReset(accId, resetsAt, {
            scope,
            markHitLimit,
            syncWeekly: true,
            remainingPct,
          });
          const acc = state.accounts.find((a) => a.id === accId);
          const formattedReset =
            scope === "weekly"
              ? formatWeekdayClock(resetsAt, locale)
              : formatClockHHMM(resetsAt);
          pushToast({
            variant: markHitLimit || remainingPct === 0 ? "limit" : "ready",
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
      <GlobalResetModal
        key={globalModalOpen ? "global-open" : "global-closed"}
        open={globalModalOpen}
        onClose={() => setGlobalModalOpen(false)}
        locale={locale}
        now={effectiveNow}
        availableProviders={availableProviders}
        defaultProvider={selectedAccount?.provider ?? availableProviders[0] ?? null}
        globalResets={state.globalResets}
        onAddGlobalReset={(draft) => {
          const outcome = addGlobalReset(draft);
          if (outcome.limitReached) {
            pushToast({
              variant: "limit",
              title: dict.toasts.globalResetLimitReached,
            });
            return;
          }
          pushToast({ variant: "ready", title: dict.toasts.globalResetAdded });
        }}
        onDeleteGlobalReset={(eventId) => {
          deleteGlobalReset(eventId);
          pushToast({ variant: "info", title: dict.toasts.globalResetDeleted });
        }}
      />

      <AccountBonusResetModal
        key={bonusAccount ? `bonus-${bonusAccount.id}` : "bonus-closed"}
        open={Boolean(bonusAccount)}
        onClose={() => setBonusAccountId(null)}
        locale={locale}
        now={effectiveNow}
        account={bonusAccount}
        onAddBonusReset={(accId, draft) => {
          const outcome = addAccountBonusReset(accId, draft);
          if (outcome.limitReached) {
            pushToast({
              variant: "limit",
              title: dict.toasts.bonusResetLimitReached,
            });
            return;
          }
          pushToast({ variant: "ready", title: dict.toasts.bonusResetAdded });
        }}
        onMarkUsed={(accId, bonusId) => {
          markBonusResetUsed(accId, bonusId);
          pushToast({ variant: "info", title: dict.toasts.bonusResetUsed });
        }}
        onDeleteBonusReset={(accId, bonusId) => {
          deleteAccountBonusReset(accId, bonusId);
          pushToast({ variant: "info", title: dict.toasts.bonusResetDeleted });
        }}
      />

      <DeleteAccountDialog
        account={deletingAccount}
        locale={locale}
        onClose={() => setDeletingAccount(null)}
        onConfirm={handleDelete}
      />
      <LiveSyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        locale={locale}
        state={state}
        configured={liveSync.configured}
        session={liveSync.session}
        status={liveSync.status}
        syncActivity={liveSync.syncActivity}
        syncTimestamps={liveSync.syncTimestamps}
        pendingConflict={liveSync.pendingConflict}
        onEnableLiveSync={async () => {
          const ok = await liveSync.enableLiveSync();
          if (ok) {
            pushToast({ variant: "ready", title: dict.toasts.syncEnabled });
          }
          return ok;
        }}
        onJoinRoom={async (raw) => {
          const outcome = await liveSync.joinRoomByInput(raw);
          if (outcome === "joined") {
            pushToast({ variant: "ready", title: dict.toasts.syncJoined });
          }
          return outcome;
        }}
        onResolveConflict={async (choice) => {
          const ok = await liveSync.resolveConflict(choice);
          if (ok) {
            pushToast({ variant: "ready", title: dict.toasts.syncJoined });
          }
          return ok;
        }}
        onPullNow={async () => {
          const outcome = await liveSync.pullNow();
          if (outcome === "pulled") {
            pushToast({ variant: "ready", title: dict.toasts.syncPulled });
          } else if (outcome === "up_to_date" || outcome === "empty") {
            pushToast({ variant: "info", title: dict.toasts.syncUpToDate });
          } else {
            pushToast({ variant: "limit", title: dict.toasts.syncActionFailed });
          }
          return outcome;
        }}
        onPushNow={async () => {
          const outcome = await liveSync.pushNow();
          if (outcome === "pushed") {
            pushToast({ variant: "ready", title: dict.toasts.syncPushed });
          } else {
            pushToast({ variant: "limit", title: dict.toasts.syncActionFailed });
          }
          return outcome;
        }}
        onDisconnect={() => {
          liveSync.disconnect();
          pushToast({ variant: "info", title: dict.toasts.syncDisconnected });
        }}
        onImportState={(next) => {
          replaceState({
            ...next,
            updatedAt: new Date().toISOString(),
          });
          pushToast({ variant: "ready", title: dict.toasts.backupImported });
        }}
        onExportSuccess={() => {
          pushToast({ variant: "ready", title: dict.toasts.backupExported });
        }}
      />
    </div>
  );
}
