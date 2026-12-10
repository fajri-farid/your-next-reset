"use client";

import {
  AlertCircle,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Lock,
  RefreshCw,
  Unlink,
} from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";
import { buildPairingUrl, formatPairingCode } from "@/lib/sync/pairing-link";
import type {
  SyncActivity,
  SyncSession,
  SyncStatus,
  SyncTimestamps,
} from "@/lib/sync/types";
import { formatSyncTimestamp } from "@/lib/time/format";
import { CopyActionButton } from "./CopyActionButton";
import { QrCodeSvg } from "./QrCodeSvg";

interface SyncConnectedPanelProps {
  locale: Locale;
  session: SyncSession;
  status: SyncStatus;
  syncActivity: SyncActivity | null;
  syncTimestamps: SyncTimestamps;
  manualAction: "pull" | "push" | null;
  onPullNow: () => void;
  onPushNow: () => void;
  onDisconnect: () => void;
}

/**
 * Connected "Sync Pass" layout: honest live status pill, real cloud timestamp + manual
 * Pull/Push controls, focal QR + copy buttons, and quiet disconnect control.
 */
export function SyncConnectedPanel({
  locale,
  session,
  status,
  syncActivity,
  syncTimestamps,
  manualAction,
  onPullNow,
  onPushNow,
  onDisconnect,
}: SyncConnectedPanelProps) {
  const dict = getDictionary(locale).sync;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const pairingUrl = origin ? buildPairingUrl(origin, session) : "";
  const pairingCode = formatPairingCode(session);

  const isSyncing = status === "syncing" || status === "connecting";
  const isOffline = status === "offline";
  const isError = status === "error";
  const actionDisabled = manualAction !== null || isSyncing;

  const statusToneClass = isOffline
    ? "border-status-soon/40 bg-status-soon/10 text-status-soon"
    : isError
      ? "border-status-limit/40 bg-status-limit/10 text-status-limit"
      : "border-status-ready/35 bg-status-ready/10 text-status-ready";

  const statusLabel = isSyncing
    ? dict.statusSyncingLabel
    : isOffline
      ? dict.statusOfflineLabel
      : isError
        ? dict.statusErrorLabel
        : dict.connectedLiveLabel;

  const now = new Date();
  const lastSentDisplay = syncTimestamps.lastSentAt
    ? formatSyncTimestamp(syncTimestamps.lastSentAt, now, locale)
    : dict.neverYetLabel;
  const lastSyncedDisplay = syncTimestamps.lastSyncedAt
    ? formatSyncTimestamp(syncTimestamps.lastSyncedAt, now, locale)
    : syncActivity
      ? formatSyncTimestamp(syncActivity.cloudUpdatedAt, now, locale)
      : dict.neverYetLabel;

  return (
    <div className="flex flex-col gap-5">
      {/* Compact top bar: honest connection pill on left, quiet disconnect action on right */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusToneClass}`}
        >
          {isSyncing ? (
            <RefreshCw
              className="size-3 shrink-0 motion-safe:animate-spin"
              aria-hidden="true"
            />
          ) : isOffline ? (
            <CloudOff className="size-3 shrink-0" aria-hidden="true" />
          ) : isError ? (
            <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <span
              className="size-1.5 rounded-full bg-status-ready"
              aria-hidden="true"
            />
          )}
          <span>{statusLabel}</span>
        </span>

        <button
          type="button"
          onClick={onDisconnect}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-status-limit/10 hover:text-status-limit"
        >
          <Unlink className="size-3.5" aria-hidden="true" />
          <span>{dict.disconnectButton}</span>
        </button>
      </div>

      {/* Real Last Sent / Last Synced timestamps + explicit manual Pull / Push controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-muted/50 p-3">
        <dl
          aria-live="polite"
          className="grid grid-cols-2 gap-2.5 text-left"
        >
          <div className="flex flex-col gap-0.5 rounded-lg bg-surface-elevated/70 px-2.5 py-2">
            <dt className="text-[11px] font-medium text-ink-muted">
              {dict.lastSentLabel}
            </dt>
            <dd className="font-mono text-xs font-semibold text-ink tabular-nums">
              {lastSentDisplay}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5 rounded-lg bg-surface-elevated/70 px-2.5 py-2">
            <dt className="text-[11px] font-medium text-ink-muted">
              {dict.lastSyncedLabel}
            </dt>
            <dd className="font-mono text-xs font-semibold text-ink tabular-nums">
              {lastSyncedDisplay}
            </dd>
          </div>
        </dl>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={actionDisabled}
            onClick={onPullNow}
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface-elevated px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
          >
            {manualAction === "pull" ? (
              <RefreshCw
                className="size-3.5 shrink-0 motion-safe:animate-spin"
                aria-hidden="true"
              />
            ) : (
              <CloudDownload className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {manualAction === "pull" ? dict.pullingButton : dict.pullNowButton}
            </span>
          </button>

          <button
            type="button"
            disabled={actionDisabled}
            onClick={onPushNow}
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3 text-xs font-semibold text-ink-muted transition-colors hover:border-border-strong hover:bg-surface-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            {manualAction === "push" ? (
              <RefreshCw
                className="size-3.5 shrink-0 motion-safe:animate-spin"
                aria-hidden="true"
              />
            ) : (
              <CloudUpload className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {manualAction === "push" ? dict.pushingButton : dict.pushNowButton}
            </span>
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-ink-muted">
          {dict.manualSyncHint}
        </p>
      </div>

      {/* Signature Sync Pass: viewfinder QR on left + tactile actions on right (stacks on mobile) */}
      {pairingUrl ? (
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-left">
          <QrCodeSvg value={pairingUrl} size={148} label={dict.qrCaption} />

          <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
            <div className="space-y-0.5">
              <p className="font-display text-base font-bold tracking-tight text-ink">
                {dict.connectedHeadline}
              </p>
              <p className="text-xs leading-relaxed text-ink-muted">
                {dict.connectedSubtitle}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <CopyActionButton
                textToCopy={pairingUrl}
                label={dict.copyLinkButton}
                copiedLabel={dict.copiedFeedback}
                failedLabel={dict.copyFailedFeedback}
                variant="primary"
                fullWidth
              />
              <CopyActionButton
                textToCopy={pairingCode}
                label={dict.copyCodeButton}
                copiedLabel={dict.copiedFeedback}
                failedLabel={dict.copyFailedFeedback}
                variant="secondary"
                fullWidth
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Quiet security note without heavy nested boxes */}
      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-muted">
        <Lock className="mt-0.5 size-3.5 shrink-0 text-ink-muted/80" aria-hidden="true" />
        <span>{dict.saveLinkReminder}</span>
      </p>
    </div>
  );
}
