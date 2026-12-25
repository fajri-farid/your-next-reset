"use client";

import { QuickInputDialog, AccountFormModal, GlobalResetModal, AccountBonusResetModal } from "@/features/tracker/components/DeferredDialogs";

import dynamic from "next/dynamic";
import type { ToastInput } from "@/components/ui/ToastProvider";
import { DeleteAccountDialog } from "@/features/accounts/components/DeleteAccountDialog";
import type {
  AccountConfig,
  AppStateV1,
  ProviderId,
} from "@/features/accounts/types";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import type {
  AccountBonusResetDraftInput,
  GlobalResetDraftInput,
} from "@/hooks/bonus-reset-transitions";
import type { useLiveSync } from "@/hooks/use-live-sync";
import type { AccountDraftInput } from "@/hooks/use-nextreset-state";
import { getDictionary, type Locale } from "@/lib/i18n";

// Code-split LiveSyncModal (and its `uqr` QR generator) out of the initial `/` bundle.
const LazyLiveSyncModal = dynamic(
  () =>
    import("@/features/sync/components/LiveSyncModal").then(
      (mod) => mod.LiveSyncModal,
    ),
  { ssr: false },
);

interface TrackerModalsProps {
  state: AppStateV1;
  locale: Locale;
  modalNow: Date;
  selectedAccount: AccountConfig | null;
  availableProviders: readonly ProviderId[];
  accountModalOpen: boolean;
  editingAccount: AccountConfig | null;
  deletingAccount: AccountConfig | null;
  quickModalOpen: boolean;
  quickAccountId: string | null;
  globalModalOpen: boolean;
  bonusAccount: AccountConfig | null;
  syncModalOpen: boolean;
  syncModalMounted: boolean;
  liveSync: ReturnType<typeof useLiveSync>;
  pushToast: (toast: ToastInput) => void;
  onCloseAccountModal: () => void;
  onSaveAccount: (draft: AccountDraftInput, editingId: string | null) => void;
  onCloseDeleteModal: () => void;
  onConfirmDelete: (account: AccountConfig) => void;
  onCloseQuickModal: () => void;
  onStartFromTime: (
    accountId: string,
    startedAt: Date,
    hitLimit: boolean,
    remainingPct?: number | null,
  ) => void;
  onApplyPlatformReset: (
    accountId: string,
    resetsAt: Date,
    scope: "short" | "weekly",
    hitLimit: boolean,
    remainingPct?: number | null,
  ) => void;
  onApplySmartBundle: (
    accountId: string,
    bundle: ParsedSmartQuotaPaste,
    forceHitLimit: boolean,
  ) => void;
  onUpdateQuotaById: (
    accountId: string,
    scope: "short" | "weekly",
    remainingPct: number | null,
    options?: { clearHitLimit?: boolean },
  ) => void;
  onClearWeekly: (accountId: string) => void;
  onCloseGlobalModal: () => void;
  onAddGlobalReset: (draft: GlobalResetDraftInput) => { limitReached: boolean };
  onDeleteGlobalReset: (eventId: string) => void;
  onCloseBonusModal: () => void;
  onAddBonusReset: (
    accountId: string,
    draft: AccountBonusResetDraftInput,
  ) => { limitReached: boolean };
  onMarkBonusUsed: (accountId: string, bonusId: string) => void;
  onDeleteBonusReset: (accountId: string, bonusId: string) => void;
  onCloseSyncModal: () => void;
  onReplaceState: (next: AppStateV1) => void;
}

/**
 * Isolated modal host for `TrackerPageView`. Uses a modal-open anchor timestamp
 * instead of the 1-second live clock and lazy-loads `LiveSyncModal` on demand.
 */
export function TrackerModals({
  state,
  locale,
  modalNow,
  selectedAccount,
  availableProviders,
  accountModalOpen,
  editingAccount,
  deletingAccount,
  quickModalOpen,
  quickAccountId,
  globalModalOpen,
  bonusAccount,
  syncModalOpen,
  syncModalMounted,
  liveSync,
  pushToast,
  onCloseAccountModal,
  onSaveAccount,
  onCloseDeleteModal,
  onConfirmDelete,
  onCloseQuickModal,
  onStartFromTime,
  onApplyPlatformReset,
  onApplySmartBundle,
  onUpdateQuotaById,
  onClearWeekly,
  onCloseGlobalModal,
  onAddGlobalReset,
  onDeleteGlobalReset,
  onCloseBonusModal,
  onAddBonusReset,
  onMarkBonusUsed,
  onDeleteBonusReset,
  onCloseSyncModal,
  onReplaceState,
}: TrackerModalsProps) {
  const dict = getDictionary(locale);

  return (
    <>
      {accountModalOpen && (
        <AccountFormModal
          key={editingAccount?.id ?? (accountModalOpen ? "new-open" : "closed")}
          open={accountModalOpen}
          onClose={onCloseAccountModal}
          locale={locale}
          editingAccount={editingAccount}
          existingAccounts={state.accounts}
          onSave={onSaveAccount}
        />
      )}

      {quickModalOpen && (
        <QuickInputDialog
          key={`${quickAccountId ?? "none"}-${quickModalOpen ? "open" : "closed"}`}
          open={quickModalOpen}
          onClose={onCloseQuickModal}
          locale={locale}
          now={modalNow}
          account={
            state.accounts.find((a) => a.id === quickAccountId) ?? selectedAccount
          }
          onStartFromTime={onStartFromTime}
          onApplyPlatformReset={onApplyPlatformReset}
          onApplySmartBundle={onApplySmartBundle}
          onUpdateQuota={onUpdateQuotaById}
          onClearWeekly={onClearWeekly}
        />
      )}

      {globalModalOpen && (
        <GlobalResetModal
          key={globalModalOpen ? "global-open" : "global-closed"}
          open={globalModalOpen}
          onClose={onCloseGlobalModal}
          locale={locale}
          now={modalNow}
          availableProviders={availableProviders}
          defaultProvider={
            selectedAccount?.provider ?? availableProviders[0] ?? null
          }
          globalResets={state.globalResets}
          onAddGlobalReset={(draft) => {
            const outcome = onAddGlobalReset(draft);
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
            onDeleteGlobalReset(eventId);
            pushToast({ variant: "info", title: dict.toasts.globalResetDeleted });
          }}
        />
      )}

      {bonusAccount && (
        <AccountBonusResetModal
          key={bonusAccount ? `bonus-${bonusAccount.id}` : "bonus-closed"}
          open={Boolean(bonusAccount)}
          onClose={onCloseBonusModal}
          locale={locale}
          now={modalNow}
          account={bonusAccount}
          onAddBonusReset={(accId, draft) => {
            const outcome = onAddBonusReset(accId, draft);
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
            onMarkBonusUsed(accId, bonusId);
            pushToast({ variant: "info", title: dict.toasts.bonusResetUsed });
          }}
          onDeleteBonusReset={(accId, bonusId) => {
            onDeleteBonusReset(accId, bonusId);
            pushToast({ variant: "info", title: dict.toasts.bonusResetDeleted });
          }}
        />
      )}

      <DeleteAccountDialog
        account={deletingAccount}
        locale={locale}
        onClose={onCloseDeleteModal}
        onConfirm={onConfirmDelete}
      />

      {syncModalMounted || syncModalOpen || liveSync.pendingConflict ? (
        <LazyLiveSyncModal
          open={syncModalOpen}
          onClose={onCloseSyncModal}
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
            onReplaceState({
              ...next,
              updatedAt: new Date().toISOString(),
            });
            pushToast({ variant: "ready", title: dict.toasts.backupImported });
          }}
          onExportSuccess={() => {
            pushToast({ variant: "ready", title: dict.toasts.backupExported });
          }}
        />
      ) : null}
    </>
  );
}
