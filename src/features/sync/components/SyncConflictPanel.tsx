"use client";

import { AlertTriangle, CloudDownload, Laptop } from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { PendingJoinConflict } from "@/lib/sync/types";

interface SyncConflictPanelProps {
  conflict: PendingJoinConflict;
  locale: Locale;
  busy: boolean;
  onResolve: (choice: "use_remote" | "use_local" | "cancel") => void;
}

/**
 * Explicit choice panel shown when joining an existing sync room while the current
 * browser already contains custom accounts, preventing silent overwrites.
 */
export function SyncConflictPanel({
  conflict,
  locale,
  busy,
  onResolve,
}: SyncConflictPanelProps) {
  const dict = getDictionary(locale).sync;

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-status-soon/45 bg-status-soon/10 p-4">
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className="mt-0.5 size-4 shrink-0 text-status-soon"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{dict.conflictTitle}</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            {dict.conflictBody}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onResolve("use_remote")}
          className="flex cursor-pointer flex-col items-start gap-1 rounded-lg border border-accent/50 bg-accent/10 px-3.5 py-2.5 text-left transition-colors hover:bg-accent/15 disabled:opacity-60"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
            <CloudDownload className="size-3.5" aria-hidden="true" />
            {dict.conflictRemoteLabel}
          </span>
          <span className="font-mono text-xs text-ink-muted">
            {conflict.remoteState.accounts.length} {dict.conflictAccountsSuffix}
          </span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onResolve("use_local")}
          className="flex cursor-pointer flex-col items-start gap-1 rounded-lg border border-border bg-surface-elevated px-3.5 py-2.5 text-left transition-colors hover:bg-surface-muted disabled:opacity-60"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Laptop className="size-3.5" aria-hidden="true" />
            {dict.conflictLocalLabel}
          </span>
          <span className="font-mono text-xs text-ink-muted">
            {conflict.localState.accounts.length} {dict.conflictAccountsSuffix}
          </span>
        </button>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={busy}
          onClick={() => onResolve("cancel")}
          className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
        >
          {dict.conflictCancel}
        </button>
      </div>
    </div>
  );
}
