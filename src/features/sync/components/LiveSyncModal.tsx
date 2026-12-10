"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import type { AppStateV1 } from "@/features/accounts/types";
import type {
  JoinRoomOutcome,
  ManualPullOutcome,
  ManualPushOutcome,
} from "@/hooks/use-live-sync";
import { getDictionary, type Locale } from "@/lib/i18n";
import type {
  PendingJoinConflict,
  SyncActivity,
  SyncSession,
  SyncStatus,
  SyncTimestamps,
} from "@/lib/sync/types";
import { SyncBackupSection } from "./SyncBackupSection";
import { SyncConflictPanel } from "./SyncConflictPanel";
import { SyncConnectedPanel } from "./SyncConnectedPanel";
import { SyncSetupPanel } from "./SyncSetupPanel";

interface LiveSyncModalProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  state: AppStateV1;
  configured: boolean;
  session: SyncSession | null;
  status: SyncStatus;
  syncActivity: SyncActivity | null;
  syncTimestamps: SyncTimestamps;
  pendingConflict: PendingJoinConflict | null;
  onEnableLiveSync: () => Promise<boolean>;
  onJoinRoom: (rawInput: string) => Promise<JoinRoomOutcome>;
  onResolveConflict: (choice: "use_remote" | "use_local" | "cancel") => Promise<boolean>;
  onPullNow: () => Promise<ManualPullOutcome>;
  onPushNow: () => Promise<ManualPushOutcome>;
  onDisconnect: () => void;
  onImportState: (next: AppStateV1) => void;
  onExportSuccess: () => void;
}

/**
 * Modal for anonymous E2EE Live Sync pairing, live Sync Pass display,
 * pairing conflict resolution, and 1-click offline backups.
 */
export function LiveSyncModal({
  open,
  onClose,
  locale,
  state,
  configured,
  session,
  status,
  syncActivity,
  syncTimestamps,
  pendingConflict,
  onEnableLiveSync,
  onJoinRoom,
  onResolveConflict,
  onPullNow,
  onPushNow,
  onDisconnect,
  onImportState,
  onExportSuccess,
}: LiveSyncModalProps) {
  const dict = getDictionary(locale).sync;
  const [errorText, setErrorText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [manualAction, setManualAction] = useState<"pull" | "push" | null>(null);

  const handleEnable = async () => {
    setErrorText(null);
    setBusy(true);
    const ok = await onEnableLiveSync();
    setBusy(false);
    if (!ok) {
      setErrorText(dict.errorGeneric);
    }
  };

  const handleJoin = async (rawInput: string) => {
    setErrorText(null);
    setBusy(true);
    const outcome = await onJoinRoom(rawInput);
    setBusy(false);

    if (outcome === "invalid_code") {
      setErrorText(dict.errorInvalidCode);
    } else if (outcome === "decrypt_failed") {
      setErrorText(dict.errorDecrypt);
    } else if (outcome === "error") {
      setErrorText(dict.errorGeneric);
    }
  };

  const handleResolveConflict = async (
    choice: "use_remote" | "use_local" | "cancel",
  ) => {
    setErrorText(null);
    setBusy(true);
    await onResolveConflict(choice);
    setBusy(false);
  };

  const handlePullNow = async () => {
    setErrorText(null);
    setManualAction("pull");
    const outcome = await onPullNow();
    setManualAction(null);
    if (outcome === "decrypt_failed") {
      setErrorText(dict.errorDecrypt);
    } else if (outcome === "error" || outcome === "offline") {
      setErrorText(dict.errorGeneric);
    }
  };

  const handlePushNow = async () => {
    setErrorText(null);
    setManualAction("push");
    const outcome = await onPushNow();
    setManualAction(null);
    if (outcome === "error" || outcome === "offline") {
      setErrorText(dict.errorGeneric);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={dict.modalTitle} closeLabel={dict.close}>
      <div className="flex flex-col">
        <div className="flex flex-col gap-4 px-5 py-5">
          {pendingConflict ? (
            <SyncConflictPanel
              conflict={pendingConflict}
              locale={locale}
              busy={busy}
              onResolve={(choice) => void handleResolveConflict(choice)}
            />
          ) : !configured ? (
            <p className="text-xs leading-relaxed text-ink-muted">
              {dict.unconfiguredNotice}
            </p>
          ) : session ? (
            <SyncConnectedPanel
              locale={locale}
              session={session}
              status={status}
              syncActivity={syncActivity}
              syncTimestamps={syncTimestamps}
              manualAction={manualAction}
              onPullNow={() => void handlePullNow()}
              onPushNow={() => void handlePushNow()}
              onDisconnect={onDisconnect}
            />
          ) : (
            <SyncSetupPanel
              locale={locale}
              status={status}
              busy={busy}
              onEnable={() => void handleEnable()}
              onJoinSubmit={(raw) => void handleJoin(raw)}
            />
          )}

          {errorText ? (
            <p role="alert" className="text-xs font-medium text-status-limit">
              {errorText}
            </p>
          ) : null}
        </div>

        <SyncBackupSection
          state={state}
          locale={locale}
          showPrivacyTag={!session && configured && !pendingConflict}
          onImportState={onImportState}
          onExportSuccess={onExportSuccess}
        />
      </div>
    </Dialog>
  );
}
