"use client";

import { AlertCircle, Cloud, CloudOff, RefreshCw } from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { SyncStatus } from "@/lib/sync/types";

interface SyncStatusButtonProps {
  status: SyncStatus;
  locale: Locale;
  onClick: () => void;
}

/**
 * Compact header trigger displaying the current Live Sync state with stable width
 * and calm visual transitions so background syncs never jitter neighboring controls.
 */
export function SyncStatusButton({
  status,
  locale,
  onClick,
}: SyncStatusButtonProps) {
  const dict = getDictionary(locale).sync;

  const isSynced = status === "synced";
  const isSyncing = status === "syncing";
  const isConnecting = status === "connecting";
  const isOffline = status === "offline";
  const isError = status === "error";

  const label = isSynced
    ? dict.buttonSynced
    : isSyncing || isConnecting
      ? dict.buttonSyncing
      : isOffline
        ? dict.buttonOffline
        : isError
          ? dict.buttonError
          : dict.buttonLocal;

  // Keep background syncing in the same calm green tone as synced so quick saves feel smooth.
  const toneClass =
    isSynced || isSyncing
      ? "border-status-ready/45 bg-status-ready/10 text-status-ready hover:bg-status-ready/15"
      : isOffline
        ? "border-status-soon/45 bg-status-soon/10 text-status-soon hover:bg-status-soon/15"
        : isError
          ? "border-status-limit/45 bg-status-limit/10 text-status-limit hover:bg-status-limit/15"
          : "border-border bg-surface-elevated text-ink hover:border-border-strong hover:bg-surface-muted";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-8 min-w-[6.25rem] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-all duration-200 motion-safe:active:scale-[0.98] ${toneClass}`}
    >
      {isSyncing || isConnecting ? (
        <RefreshCw
          className="size-3.5 shrink-0 motion-safe:animate-spin"
          aria-hidden="true"
        />
      ) : isOffline ? (
        <CloudOff className="size-3.5 shrink-0" aria-hidden="true" />
      ) : isError ? (
        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Cloud className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">{label}</span>
    </button>
  );
}
