"use client";

import { useMemo, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import type { AccountConfig } from "@/features/accounts/types";
import { ShortWindowFields } from "@/features/tracker/components/ShortWindowFields";
import { SmartPasteInput } from "@/features/tracker/components/SmartPasteInput";
import { parsePlatformResetText } from "@/features/tracker/engine/smart-paste";
import { getDictionary, type Locale } from "@/lib/i18n";
import { parseClockHHMM } from "@/lib/time/format";

interface QuickInputDialogProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  account: AccountConfig | null;
  now: Date;
  onStartFromTime: (
    accountId: string,
    startedAt: Date,
    markHitLimit: boolean,
  ) => void;
  onApplyPlatformReset: (
    accountId: string,
    resetsAt: Date,
    scope: "short" | "weekly",
    markHitLimit: boolean,
  ) => void;
  onClearWeekly: (accountId: string) => void;
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

/**
 * Modal for updating an account's short session or 7-day reset timestamp via
 * Smart Paste, quick offset presets, exact start time, or direct weekly datetime input.
 */
export function QuickInputDialog({
  open,
  onClose,
  locale,
  account,
  now,
  onStartFromTime,
  onApplyPlatformReset,
  onClearWeekly,
}: QuickInputDialogProps) {
  const dict = getDictionary(locale).quickModal;
  const [activeTab, setActiveTab] = useState<"short" | "weekly">("short");
  const [offsetMinutes, setOffsetMinutes] = useState<number | null>(0);
  const [manualStartTime, setManualStartTime] = useState("");
  const [weeklyDateTime, setWeeklyDateTime] = useState(
    toDatetimeLocalValue(account?.state.weekly.resetsAt),
  );
  const [pasteText, setPasteText] = useState("");
  const [markHitLimit, setMarkHitLimit] = useState(false);

  const parsedPaste = useMemo(() => {
    if (!pasteText.trim()) return null;
    return parsePlatformResetText(pasteText, now);
  }, [pasteText, now]);

  const effectiveHitLimit = markHitLimit || Boolean(parsedPaste?.suggestHitLimit);
  const shortHoursValue = account
    ? Math.round((account.shortRule.durationMinutes / 60) * 10) / 10
    : 5;
  const shortHoursLabel = `${shortHoursValue}${locale === "id" ? "j" : "h"}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;

    if (parsedPaste) {
      onApplyPlatformReset(
        account.id,
        parsedPaste.resetsAt,
        parsedPaste.targetScope,
        effectiveHitLimit,
      );
      onClose();
      return;
    }

    if (activeTab === "weekly") {
      if (weeklyDateTime) {
        const parsed = new Date(weeklyDateTime);
        if (!Number.isNaN(parsed.getTime())) {
          onApplyPlatformReset(account.id, parsed, "weekly", effectiveHitLimit);
        }
      }
      onClose();
      return;
    }

    const submitNow = new Date();
    if (manualStartTime) {
      const parsedClock = parseClockHHMM(manualStartTime);
      if (parsedClock) {
        const startedAt = new Date(submitNow.getTime());
        startedAt.setHours(parsedClock.hours, parsedClock.minutes, 0, 0);
        if (startedAt.getTime() > submitNow.getTime()) {
          startedAt.setDate(startedAt.getDate() - 1);
        }
        onStartFromTime(account.id, startedAt, effectiveHitLimit);
        onClose();
        return;
      }
    }

    const startedAt = new Date(
      submitNow.getTime() - (offsetMinutes ?? 0) * 60 * 1000,
    );
    onStartFromTime(account.id, startedAt, effectiveHitLimit);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={account ? `${dict.title} · ${account.label}` : dict.title}
      closeLabel={dict.close}
    >
      <form onSubmit={handleSubmit}>
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
          {account?.weeklyRule.enabled ? (
            <div
              role="tablist"
              className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface-muted p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "short"}
                onClick={() => setActiveTab("short")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === "short"
                    ? "bg-accent text-accent-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {dict.tabShort} ({shortHoursLabel})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "weekly"}
                onClick={() => setActiveTab("weekly")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === "weekly"
                    ? "bg-accent text-accent-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {dict.tabWeekly}
              </button>
            </div>
          ) : null}

          <SmartPasteInput
            value={pasteText}
            onChange={setPasteText}
            parsed={parsedPaste}
            locale={locale}
            label={dict.smartPasteLabel}
            placeholder={dict.smartPastePlaceholder}
            matchedLabel={dict.smartPasteMatched}
            scopeShortLabel={dict.scopeShort}
            scopeWeeklyLabel={dict.scopeWeekly}
          />

          {activeTab === "short" ? (
            <ShortWindowFields
              dict={dict}
              offsetMinutes={offsetMinutes}
              manualStartTime={manualStartTime}
              hasPasteText={Boolean(pasteText.trim())}
              effectiveHitLimit={effectiveHitLimit}
              onSelectOffset={(minutes) => {
                setOffsetMinutes(minutes);
                setManualStartTime("");
                setPasteText("");
              }}
              onChangeManualStart={(value) => {
                setManualStartTime(value);
                if (value) {
                  setOffsetMinutes(null);
                  setPasteText("");
                }
              }}
              onChangeHitLimit={setMarkHitLimit}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="nr-weekly-dt"
                  className="text-xs font-semibold text-ink"
                >
                  {dict.weeklyDateTimeLabel}
                </label>
                <input
                  id="nr-weekly-dt"
                  type="datetime-local"
                  value={weeklyDateTime}
                  onChange={(e) => {
                    setWeeklyDateTime(e.target.value);
                    setPasteText("");
                  }}
                  className="nr-tabular w-full rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-sm text-ink"
                />
                <span className="text-xs text-ink-muted">{dict.weeklyHint}</span>
              </div>

              {account?.state.weekly.resetsAt ? (
                <button
                  type="button"
                  onClick={() => {
                    onClearWeekly(account.id);
                    onClose();
                  }}
                  className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-status-limit/40 bg-status-limit/12 px-3 py-1.5 text-xs font-semibold text-status-limit transition-colors hover:bg-status-limit/20"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  {dict.clearWeekly}
                </button>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border bg-surface-muted px-4 py-3.5 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface"
          >
            {dict.cancel}
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <Check className="size-3.5" aria-hidden="true" />
            {dict.apply}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
