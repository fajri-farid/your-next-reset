"use client";

import { useState } from "react";
import { AlertTriangle, CloudDownload, CloudUpload } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import type { PendingPocketPullConflict } from "@/hooks/use-live-sync";
import { getDictionary, type Locale } from "@/lib/i18n";

interface PocketPullConfirmDialogProps {
  conflict: PendingPocketPullConflict | null;
  localAccountCount: number;
  locale: Locale;
  onResolve: (choice: "pull" | "push" | "cancel") => Promise<void>;
}

/**
 * Safeguard dialog surfaced in `/pocket` when tapping the pull-only Refresh (`↻`)
 * button while this device still holds unsent local edits that differ from the cloud room.
 */
export function PocketPullConfirmDialog({
  conflict,
  localAccountCount,
  locale,
  onResolve,
}: PocketPullConfirmDialogProps) {
  const dict = getDictionary(locale);
  const tPocket = dict.pocket;
  const tSync = dict.sync;
  const [busy, setBusy] = useState(false);

  const handleChoose = async (choice: "pull" | "push" | "cancel") => {
    if (busy) return;
    setBusy(true);
    try {
      await onResolve(choice);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={Boolean(conflict)}
      onClose={() => {
        if (!busy) {
          void handleChoose("cancel");
        }
      }}
      title={tPocket.pullConfirmTitle}
      closeLabel={tSync.close}
    >
      <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-status-soon/45 bg-status-soon/10 p-3">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-status-soon"
            aria-hidden="true"
          />
          <p className="text-xs leading-relaxed text-ink">
            {tPocket.pullConfirmBody}
          </p>
        </div>

        {conflict ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleChoose("pull")}
              className="flex min-h-11 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-xl border border-accent/55 bg-accent/12 px-3.5 py-2.5 text-left transition-colors hover:bg-accent/18 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                <CloudDownload className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{tPocket.pullConfirmPullButton}</span>
              </span>
              <span className="font-mono text-[11px] text-ink-muted">
                {conflict.remoteState.accounts.length} {tSync.conflictAccountsSuffix}
              </span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleChoose("push")}
              className="flex min-h-11 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-xl border border-border bg-surface-elevated px-3.5 py-2.5 text-left transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <CloudUpload className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{tPocket.pullConfirmPushButton}</span>
              </span>
              <span className="font-mono text-[11px] text-ink-muted">
                {localAccountCount} {tSync.conflictAccountsSuffix}
              </span>
            </button>
          </div>
        ) : null}
      </div>

      <div className="flex justify-end border-t border-border bg-surface-muted px-4 py-3 sm:px-5">
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={() => void handleChoose("cancel")}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface-elevated px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
        >
          {tPocket.pullConfirmCancel}
        </button>
      </div>
    </Dialog>
  );
}
