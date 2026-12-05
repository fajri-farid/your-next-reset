"use client";

import { useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { AccountFormModal } from "@/features/accounts/components/AccountFormModal";
import { DeleteAccountDialog } from "@/features/accounts/components/DeleteAccountDialog";
import type { AccountConfig, ProviderId } from "@/features/accounts/types";
import { AccountCard } from "@/features/tracker/components/AccountCard";
import { DayResetChain } from "@/features/tracker/components/DayResetChain";
import { EmptyAccountsState } from "@/features/tracker/components/EmptyAccountsState";
import { QuickInputDialog } from "@/features/tracker/components/QuickInputDialog";
import { useDynamicTabTitle } from "@/features/tracker/hooks/use-dynamic-tab-title";
import { useLiveClock } from "@/features/tracker/hooks/use-live-clock";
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
    addAccount,
    quickAddPreset,
    updateAccount,
    deleteAccount,
    selectAccount,
    startShortWindow,
    applyPlatformReset,
    markHitLimit,
    markFresh,
    clearWeeklyWindow,
    updatePreferences,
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

  const locale = state.preferences.locale;
  const dict = getDictionary(locale);

  useDynamicTabTitle(state.accounts, state.selectedAccountId, now);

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

  const effectiveNow = now ?? new Date(state.updatedAt);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
      <SiteHeader
        locale={locale}
        onChangeLocale={(nextLocale) => updatePreferences({ locale: nextLocale })}
        onOpenAddAccount={handleOpenAdd}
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
            <section className="flex flex-col gap-3">
              <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
                {dict.accountsSection.title}
              </h2>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {state.accounts.map((account) => (
                  <AccountCard
                    key={account.id}
                    account={account}
                    now={effectiveNow}
                    locale={locale}
                    isSelected={selectedAccount?.id === account.id}
                    hasMultipleAccounts={state.accounts.length > 1}
                    onSelect={() => selectAccount(account.id)}
                    onOpenAndStart={() => handleOpenAndStart(account)}
                    onHitLimit={() => handleHitLimit(account)}
                    onMarkFresh={() => handleMarkFresh(account)}
                    onSetTime={() => handleOpenQuickModal(account.id)}
                    onEdit={() => handleOpenEdit(account)}
                    onDelete={() => setDeletingAccount(account)}
                  />
                ))}
              </div>
            </section>

            {selectedAccount ? (
              <DayResetChain
                account={selectedAccount}
                accounts={state.accounts}
                preferences={state.preferences}
                now={effectiveNow}
                locale={locale}
                onSelectAccount={selectAccount}
                onChangeSleepTime={(sleepTime) =>
                  updatePreferences({ sleepTime })
                }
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
        onStartFromTime={(accId, startedAt, markHitLimit) => {
          const result = startShortWindow(accId, startedAt, {
            syncWeekly: true,
            markHitLimit,
          });
          const acc = state.accounts.find((a) => a.id === accId);
          pushToast({
            variant: markHitLimit ? "limit" : "ready",
            title: `${dict.toasts.resetUpdated}${acc ? ` · ${acc.label}` : ""}`,
            body: result
              ? `${dict.accountsSection.resetsAt} ${formatClockHHMM(result.resetsAt)}`
              : undefined,
          });
        }}
        onApplyPlatformReset={(accId, resetsAt, scope, markHitLimit) => {
          applyPlatformReset(accId, resetsAt, {
            scope,
            markHitLimit,
            syncWeekly: true,
          });
          const acc = state.accounts.find((a) => a.id === accId);
          const formattedReset =
            scope === "weekly"
              ? formatWeekdayClock(resetsAt, locale)
              : formatClockHHMM(resetsAt);
          pushToast({
            variant: markHitLimit ? "limit" : "ready",
            title: `${dict.toasts.resetUpdated}${acc ? ` · ${acc.label}` : ""}`,
            body: `${dict.accountsSection.resetsAt} ${formattedReset}`,
          });
        }}
        onClearWeekly={(accId) => {
          clearWeeklyWindow(accId);
          pushToast({
            variant: "info",
            title: dict.toasts.weeklyCleared,
          });
        }}
      />
      <DeleteAccountDialog
        account={deletingAccount}
        locale={locale}
        onClose={() => setDeletingAccount(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
