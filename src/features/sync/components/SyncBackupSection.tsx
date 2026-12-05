"use client";

import { useRef, useState } from "react";
import { Download, ShieldCheck, Upload } from "lucide-react";
import type { AppStateV1 } from "@/features/accounts/types";
import { getDictionary, type Locale } from "@/lib/i18n";
import { validateAndNormalizeState } from "@/lib/storage/validator";

interface SyncBackupSectionProps {
  state: AppStateV1;
  locale: Locale;
  showPrivacyTag?: boolean;
  onImportState: (next: AppStateV1) => void;
  onExportSuccess: () => void;
}

const MAX_IMPORT_BYTES = 128 * 1024; // 128 KB defensive limit

/**
 * Quiet modal footer bar providing 1-click offline Export/Import actions alongside
 * a concise encryption note—avoiding extra nested accordion boxes.
 */
export function SyncBackupSection({
  state,
  locale,
  showPrivacyTag = false,
  onImportState,
  onExportSuccess,
}: SyncBackupSectionProps) {
  const dict = getDictionary(locale).sync;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleExport = () => {
    const serialized = JSON.stringify(state, null, 2);
    const blob = new Blob([serialized], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `yournextreset-backup-${stamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onExportSuccess();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      setImportError(dict.importError);
      return;
    }

    try {
      const text = await file.text();
      const validated = validateAndNormalizeState(text);
      if (validated.recoveredFromCorruption) {
        setImportError(dict.importError);
        return;
      }
      setImportError(null);
      onImportState({
        ...validated.state,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      setImportError(dict.importError);
    }
  };

  return (
    <div className="border-t border-border bg-surface-elevated/55 px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
          {showPrivacyTag ? (
            <>
              <ShieldCheck
                className="size-3.5 shrink-0 text-status-ready"
                aria-hidden="true"
              />
              <span>{dict.privacyShort}</span>
            </>
          ) : (
            <span>{dict.backupLabel}</span>
          )}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-ink transition-colors hover:border-border-strong hover:bg-surface-muted"
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>{dict.exportButton}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-ink transition-colors hover:border-border-strong hover:bg-surface-muted"
          >
            <Upload className="size-3.5" aria-hidden="true" />
            <span>{dict.importButton}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
            aria-label={dict.importButton}
          />
        </div>
      </div>

      {importError ? (
        <p role="alert" className="mt-2 text-xs text-status-limit">
          {importError}
        </p>
      ) : null}
    </div>
  );
}
