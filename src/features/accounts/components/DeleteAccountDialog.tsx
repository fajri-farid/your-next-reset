"use client";

import { Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import type { AccountConfig } from "@/features/accounts/types";
import { getDictionary, type Locale } from "@/lib/i18n";

interface DeleteAccountDialogProps {
  account: AccountConfig | null;
  locale: Locale;
  onClose: () => void;
  onConfirm: (account: AccountConfig) => void;
}

/**
 * Confirmation modal before permanently removing a tracked account and its saved timer.
 */
export function DeleteAccountDialog({
  account,
  locale,
  onClose,
  onConfirm,
}: DeleteAccountDialogProps) {
  const dict = getDictionary(locale).deleteModal;

  return (
    <Dialog
      open={Boolean(account)}
      onClose={onClose}
      title={dict.title}
      closeLabel={dict.close}
    >
      <div className="px-5 py-4 text-sm leading-relaxed text-ink-muted">
        {account ? (
          <p>
            {dict.bodyPrefix}{" "}
            <strong className="font-semibold text-ink">{account.label}</strong>{" "}
            {dict.bodySuffix}
          </p>
        ) : null}
      </div>

      <div className="flex justify-end gap-2 border-t border-border bg-surface-muted px-5 py-3.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-border bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface"
        >
          {dict.cancel}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!account) return;
            onConfirm(account);
            onClose();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          {dict.confirm}
        </button>
      </div>
    </Dialog>
  );
}
