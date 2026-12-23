"use client";

import type {
  AccountConfig,
  AppStateV1,
  ProviderId,
} from "@/features/accounts/types";
import { SayHiPlanner } from "@/features/planner/components/SayHiPlanner";
import { AccountCard } from "@/features/tracker/components/AccountCard";
import {
  AccountsToolbar,
  type AccountsViewMode,
} from "@/features/tracker/components/AccountsToolbar";
import { CompactAccountRow } from "@/features/tracker/components/CompactAccountRow";
import { DayResetChain } from "@/features/tracker/components/DayResetChain";
import { GlobalResetStrip } from "@/features/tracker/components/GlobalResetStrip";
import { RelaySignalStrip } from "@/features/tracker/components/RelaySignalStrip";
import { getUpcomingGlobalResets } from "@/features/tracker/engine/effective-reset";
import { evaluateRelaySignal } from "@/features/tracker/engine/relay-signal";
import { useLiveClock } from "@/features/tracker/hooks/use-live-clock";
import type { Locale } from "@/lib/i18n";

interface TrackerLiveBoardProps {
  state: AppStateV1;
  locale: Locale;
  selectedAccount: AccountConfig | null;
  providerFilter: ProviderId | "all";
  viewMode: AccountsViewMode;
  alertsEnabled: boolean;
  alertsInBackground: boolean;
  onToggleAlerts: () => void;
  onChangeProviderFilter: (provider: ProviderId | "all") => void;
  onChangeViewMode: (mode: AccountsViewMode) => void;
  onSelectAccount: (accountId: string) => void;
  onJumpToSchedule: (accountId?: string) => void;
  onJumpToAccounts: () => void;
  onOpenAndStart: (account: AccountConfig) => void;
  onHitLimit: (account: AccountConfig) => void;
  onMarkFresh: (account: AccountConfig) => void;
  onOpenQuickModal: (accountId: string) => void;
  onUpdateQuota: (
    account: AccountConfig,
    scope: "short" | "weekly",
    remainingPct: number | null,
  ) => void;
  onOpenGlobalModal: () => void;
  onOpenBonusModal: (accountId: string) => void;
  onDownloadedIcs: () => void;
  onEditAccount: (account: AccountConfig) => void;
  onDeleteAccount: (account: AccountConfig) => void;
  onChangeSleepTime: (sleepTime: string) => void;
}

/**
 * Isolated live-clock workspace for the main tracker dashboard.
 * Keeps 1-second timer ticks scoped to cards, strips, and `DayResetChain` so
 * the page header, footer, and closed modals never re-render every second.
 */
export function TrackerLiveBoard({
  state,
  locale,
  selectedAccount,
  providerFilter,
  viewMode,
  alertsEnabled,
  alertsInBackground,
  onToggleAlerts,
  onChangeProviderFilter,
  onChangeViewMode,
  onSelectAccount,
  onJumpToSchedule,
  onJumpToAccounts,
  onOpenAndStart,
  onHitLimit,
  onMarkFresh,
  onOpenQuickModal,
  onUpdateQuota,
  onOpenGlobalModal,
  onOpenBonusModal,
  onDownloadedIcs,
  onEditAccount,
  onDeleteAccount,
  onChangeSleepTime,
}: TrackerLiveBoardProps) {
  const now = useLiveClock(1000);
  const effectiveNow = now ?? new Date(state.updatedAt);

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

  const filteredAccounts =
    providerFilter === "all"
      ? state.accounts
      : state.accounts.filter((acc) => acc.provider === providerFilter);
  const visibleAccounts =
    filteredAccounts.length > 0 ? filteredAccounts : state.accounts;
  const effectiveViewMode: AccountsViewMode =
    state.accounts.length >= 3 ? viewMode : "cards";

  return (
    <>
      <SayHiPlanner accounts={state.accounts} globalResets={state.globalResets} now={effectiveNow} locale={locale} />
      <section
        id="accounts-section"
        className="flex scroll-mt-4 flex-col gap-3"
      >
        <AccountsToolbar
          accounts={state.accounts}
          locale={locale}
          providerFilter={filteredAccounts.length > 0 ? providerFilter : "all"}
          viewMode={effectiveViewMode}
          upcomingGlobalCount={upcomingGlobalResets.length}
          notificationsEnabled={alertsEnabled}
          notificationsInBackground={alertsInBackground}
          onOpenGlobalResets={onOpenGlobalModal}
          onToggleNotifications={onToggleAlerts}
          onChangeProviderFilter={onChangeProviderFilter}
          onChangeViewMode={onChangeViewMode}
          onJumpToSchedule={() => onJumpToSchedule()}
        />

        <GlobalResetStrip
          globalResets={state.globalResets}
          now={effectiveNow}
          locale={locale}
          onManage={onOpenGlobalModal}
        />

        <RelaySignalStrip
          signal={relaySignal}
          locale={locale}
          selectedAccountId={selectedAccount?.id ?? null}
          onStartAccount={onOpenAndStart}
          onSelectAccount={onSelectAccount}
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
                onSelect={() => onSelectAccount(account.id)}
                onJumpToSchedule={() => onJumpToSchedule(account.id)}
                onOpenAndStart={() => onOpenAndStart(account)}
                onHitLimit={() => onHitLimit(account)}
                onMarkFresh={() => onMarkFresh(account)}
                onSetTime={() => onOpenQuickModal(account.id)}
                onUpdateQuota={(scope, pct) => onUpdateQuota(account, scope, pct)}
                onManageBonusResets={() => onOpenBonusModal(account.id)}
                onEdit={() => onEditAccount(account)}
                onDelete={() => onDeleteAccount(account)}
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
                onSelect={() => onSelectAccount(account.id)}
                onJumpToSchedule={() => onJumpToSchedule(account.id)}
                onOpenAndStart={() => onOpenAndStart(account)}
                onHitLimit={() => onHitLimit(account)}
                onMarkFresh={() => onMarkFresh(account)}
                onSetTime={() => onOpenQuickModal(account.id)}
                onUpdateQuota={(scope, pct) => onUpdateQuota(account, scope, pct)}
                onManageBonusResets={() => onOpenBonusModal(account.id)}
                onManageGlobalResets={onOpenGlobalModal}
                onDownloadedIcs={onDownloadedIcs}
                onEdit={() => onEditAccount(account)}
                onDelete={() => onDeleteAccount(account)}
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
          onSelectAccount={onSelectAccount}
          onChangeSleepTime={onChangeSleepTime}
          onManageGlobalResets={onOpenGlobalModal}
          onManageBonusResets={() => onOpenBonusModal(selectedAccount.id)}
          onJumpToAccounts={onJumpToAccounts}
        />
      ) : null}
    </>
  );
}
