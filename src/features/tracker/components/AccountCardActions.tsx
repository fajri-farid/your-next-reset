"use client";

import {
  Clock,
  ExternalLink,
  Flame,
  Pencil,
  Play,
  RefreshCw,
  Ticket,
  Trash2,
} from "lucide-react";
import { ReminderMenuButton } from "@/features/tracker/components/ReminderMenuButton";
import { getDictionary, type Dictionary, type Locale } from "@/lib/i18n";

interface AccountCardActionsProps {
  accountId: string;
  accountLabel: string;
  hasLauncherUrl: boolean;
  weeklyBlocked: boolean;
  isReady: boolean;
  isLimit: boolean;
  resetsAt: Date | null;
  locale: Locale;
  dict: Dictionary["accountsSection"];
  onOpenAndStart: () => void;
  onHitLimit: () => void;
  onMarkFresh: () => void;
  onSetTime: () => void;
  hasActiveBonusResets?: boolean;
  onManageBonusResets: () => void;
  onDownloadedIcs: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Action toolbar for an AccountCard with state-aware primary controls,
 * quick time adjustment, edit button, and delete modal trigger.
 */
export function AccountCardActions({
  accountId,
  accountLabel,
  hasLauncherUrl,
  weeklyBlocked,
  isReady,
  isLimit,
  resetsAt,
  locale,
  dict,
  onOpenAndStart,
  onHitLimit,
  onMarkFresh,
  onSetTime,
  hasActiveBonusResets = false,
  onManageBonusResets,
  onDownloadedIcs,
  onEdit,
  onDelete,
}: AccountCardActionsProps) {
  const fullDict = getDictionary(locale);
  const reminderDict = fullDict.reminders;
  const specialDict = fullDict.specialResets;

  return (
    <div
      className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {weeklyBlocked ? null : isReady ? (
          <button
            type="button"
            onClick={onOpenAndStart}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            {hasLauncherUrl ? (
              <>
                <ExternalLink className="size-3.5" aria-hidden="true" />
                {dict.openAndStart}
              </>
            ) : (
              <>
                <Play className="size-3.5" aria-hidden="true" />
                {dict.startNow}
              </>
            )}
          </button>
        ) : !isLimit ? (
          <button
            type="button"
            onClick={onHitLimit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-status-limit/45 bg-status-limit/14 px-3 py-1.5 text-xs font-semibold text-status-limit transition-colors hover:bg-status-limit/22"
          >
            <Flame className="size-3.5" aria-hidden="true" />
            {dict.hitLimit}
          </button>
        ) : (
          <button
            type="button"
            onClick={onMarkFresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-status-ready/40 bg-status-ready/12 px-3 py-1.5 text-xs font-semibold text-status-ready transition-colors hover:bg-status-ready/20"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {dict.readyAgain}
          </button>
        )}

        <button
          type="button"
          onClick={onSetTime}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted"
        >
          <Clock className="size-3.5" aria-hidden="true" />
          {dict.setTime}
        </button>

        {!isReady && !isLimit ? (
          <button
            type="button"
            onClick={onMarkFresh}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            {dict.resetTimer}
          </button>
        ) : null}
      </div>

      <div className="flex items-center gap-1">
        {resetsAt ? (
          <ReminderMenuButton
            accountLabel={accountLabel}
            eventTitle={`${accountLabel} — ${reminderDict.eventResetSuffix}`}
            startAt={resetsAt}
            uidSeed={`${accountId}-reset`}
            locale={locale}
            compact
            onDownloadedIcs={onDownloadedIcs}
          />
        ) : null}

        <button
          type="button"
          onClick={onManageBonusResets}
          aria-label={`${specialDict.bonusButton} ${accountLabel}`}
          title={specialDict.bonusButton}
          className={`min-h-7 min-w-7 cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-surface-muted hover:text-accent ${
            hasActiveBonusResets ? "text-accent" : "text-ink-muted"
          }`}
        >
          <Ticket className="size-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onEdit}
          aria-label={`${dict.editAccount} ${accountLabel}`}
          className="min-h-7 min-w-7 cursor-pointer rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onDelete}
          aria-label={`${dict.deleteAccount} ${accountLabel}`}
          className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-status-limit/14 hover:text-status-limit"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
