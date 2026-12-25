"use client";

import type { AccountConfig, AppStateV1, ProviderId } from "@/features/accounts/types";
import { PocketAccountCard } from "@/features/pocket/components/PocketAccountCard";
import { PocketHeader } from "@/features/pocket/components/PocketHeader";
import { PocketSayHiStrip } from "@/features/pocket/components/PocketSayHiStrip";
import { DemoModeBanner } from "@/features/tracker/components/DemoModeBanner";
import { EmptyAccountsState } from "@/features/tracker/components/EmptyAccountsState";
import { RelaySignalStrip } from "@/features/tracker/components/RelaySignalStrip";
import { deriveAccountAvailability } from "@/features/tracker/engine/account-availability";
import { evaluateRelaySignal } from "@/features/tracker/engine/relay-signal";
import { useLiveClock } from "@/features/tracker/hooks/use-live-clock";
import { getDictionary, type Locale } from "@/lib/i18n";

interface PocketLiveContentProps {
  state: AppStateV1;
  hydrated: boolean;
  locale: Locale;
  isDemoMode: boolean;
  hasRealAccounts: boolean;
  isRefreshing: boolean;
  wakeLockActive: boolean;
  onRefresh: () => void;
  onToggleWakeLock: () => void;
  onQuickAdd: (provider: ProviderId) => void;
  onTryDemo: () => void;
  onResetDemo: () => void;
  onExitDemo: () => void;
  onOpenAndStart: (account: AccountConfig) => void;
  onHitLimit: (account: AccountConfig) => void;
  onMarkFresh: (account: AccountConfig) => void;
  onOpenQuickModal: (accountId: string) => void;
  onUpdateQuota: (
    account: AccountConfig,
    scope: "short" | "weekly",
    remainingPct: number | null,
  ) => void;
  onDownloadedIcs: () => void;
}

/**
 * Isolated live-clock surface for `/pocket` (header summary, relay strip, and cards)
 * so the footer and closed dialogs never re-render every second.
 */
export function PocketLiveContent({
  state,
  hydrated,
  locale,
  isDemoMode,
  hasRealAccounts,
  isRefreshing,
  wakeLockActive,
  onRefresh,
  onToggleWakeLock,
  onQuickAdd,
  onTryDemo,
  onResetDemo,
  onExitDemo,
  onOpenAndStart,
  onHitLimit,
  onMarkFresh,
  onOpenQuickModal,
  onUpdateQuota,
  onDownloadedIcs,
}: PocketLiveContentProps) {
  const dict = getDictionary(locale);
  const now = useLiveClock(1000);
  const effectiveNow = now ?? new Date(state.updatedAt);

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
      const derived = deriveAccountAvailability(
        account,
        state.globalResets,
        effectiveNow,
      );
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

  return (
    <>
      <PocketHeader
        locale={locale}
        summaryText={summaryParts.length > 0 ? summaryParts.join(" · ") : null}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
        wakeLockActive={wakeLockActive}
        onToggleWakeLock={onToggleWakeLock}
      />

      <main className="flex flex-1 flex-col gap-3 py-3">
        {isDemoMode ? (
          <DemoModeBanner
            locale={locale}
            hasRealAccounts={hasRealAccounts}
            compact
            onResetDemo={onResetDemo}
            onExitDemo={onExitDemo}
          />
        ) : null}

        {!hydrated ? (
          <div aria-busy="true" className="flex flex-col gap-3">
            <div className="nr-card h-44 animate-pulse bg-surface-muted" />
            <div className="nr-card h-44 animate-pulse bg-surface-muted" />
          </div>
        ) : state.accounts.length === 0 ? (
          <EmptyAccountsState
            dict={dict.accountsSection}
            demoDict={dict.demo}
            onQuickAdd={onQuickAdd}
            onTryDemo={isDemoMode ? undefined : onTryDemo}
          />
        ) : (
          <>
            <PocketSayHiStrip
              sayHiPlans={state.sayHiPlans}
              accounts={state.accounts}
              globalResets={state.globalResets}
              now={effectiveNow}
              locale={locale}
              onStartAccount={onOpenAndStart}
              onDownloadedIcs={onDownloadedIcs}
            />
            <RelaySignalStrip
              signal={pocketRelaySignal}
              locale={locale}
              compact
              onStartAccount={onOpenAndStart}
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
                    onOpenAndStart={() => onOpenAndStart(account)}
                    onHitLimit={() => onHitLimit(account)}
                    onMarkFresh={() => onMarkFresh(account)}
                    onSetTime={() => onOpenQuickModal(account.id)}
                    onUpdateQuota={(scope, pct) =>
                      onUpdateQuota(account, scope, pct)
                    }
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  );
}
