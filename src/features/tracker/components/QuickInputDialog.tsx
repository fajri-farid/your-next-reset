"use client";

import { useMemo, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import type { AccountConfig } from "@/features/accounts/types";
import { QuotaPresetInput } from "@/features/tracker/components/QuotaPresetInput";
import { ShortWindowFields } from "@/features/tracker/components/ShortWindowFields";
import { SmartPasteInput } from "@/features/tracker/components/SmartPasteInput";
import {
  parseSmartQuotaPaste,
  type ParsedSmartQuotaPaste,
} from "@/features/tracker/engine/quota-paste";
import { deriveEffectiveQuota } from "@/features/tracker/engine/quota-remaining";
import {
  deriveShortWindowStatus,
  deriveWeeklyWindowStatus,
} from "@/features/tracker/engine/window-calc";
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
    remainingPct?: number | null,
  ) => void;
  onApplyPlatformReset: (
    accountId: string,
    resetsAt: Date,
    scope: "short" | "weekly",
    markHitLimit: boolean,
    remainingPct?: number | null,
  ) => void;
  onApplySmartBundle: (
    accountId: string,
    bundle: ParsedSmartQuotaPaste,
    forceHitLimit: boolean,
  ) => void;
  onUpdateQuota: (
    accountId: string,
    scope: "short" | "weekly",
    remainingPct: number | null,
    options?: { clearHitLimit?: boolean },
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
 * Modal for updating an account's short session, 7-day reset timestamp, and/or
 * remaining quota percentage (`% left`) via Smart Paste, quick presets, or direct inputs.
 */
export function QuickInputDialog({
  open,
  onClose,
  locale,
  account,
  now,
  onStartFromTime,
  onApplyPlatformReset,
  onApplySmartBundle,
  onUpdateQuota,
  onClearWeekly,
}: QuickInputDialogProps) {
  const fullDict = getDictionary(locale);
  const dict = fullDict.quickModal;
  const tQ = fullDict.quota;

  const shortDerived = account
    ? deriveShortWindowStatus(account.state.short, account.shortRule, now)
    : null;
  const hasActiveShortWindow = Boolean(
    shortDerived && shortDerived.status !== "READY",
  );
  const initialShortQuota =
    account && shortDerived
      ? deriveEffectiveQuota({
          scope: "short",
          runtime: account.state.short,
          derived: shortDerived,
          now,
        })?.remainingPct ?? null
      : null;
  const initialWeeklyQuota = account?.weeklyRule.enabled
    ? deriveEffectiveQuota({
        scope: "weekly",
        runtime: account.state.weekly,
        derived: deriveWeeklyWindowStatus(account.state.weekly, account.weeklyRule, now),
        now,
      })?.remainingPct ?? null
    : null;

  const [activeTab, setActiveTab] = useState<"short" | "weekly">("short");
  // Avoid pre-selecting "Just now" when a short window is already running,
  // so updating only `% left` never accidentally overwrites the active timer.
  const [offsetMinutes, setOffsetMinutes] = useState<number | null>(
    hasActiveShortWindow ? null : 0,
  );
  const [manualStartTime, setManualStartTime] = useState("");
  const [weeklyDateTime, setWeeklyDateTime] = useState(
    toDatetimeLocalValue(account ? deriveWeeklyWindowStatus(
      account.state.weekly, account.weeklyRule, now,
    ).resetsAt?.toISOString() ?? null : null),
  );
  const [pasteText, setPasteText] = useState("");
  const [markHitLimit, setMarkHitLimit] = useState(
    shortDerived?.status === "HIT_LIMIT",
  );
  const [hitLimitTouched, setHitLimitTouched] = useState(false);
  const [shortQuotaDraft, setShortQuotaDraft] = useState<number | null>(
    initialShortQuota,
  );
  const [shortQuotaTouched, setShortQuotaTouched] = useState(false);
  const [weeklyQuotaDraft, setWeeklyQuotaDraft] = useState<number | null>(
    initialWeeklyQuota,
  );
  const [weeklyQuotaTouched, setWeeklyQuotaTouched] = useState(false);

  const parsedBundle = useMemo(() => {
    if (!pasteText.trim()) return null;
    return parseSmartQuotaPaste(pasteText, now, activeTab);
  }, [pasteText, now, activeTab]);

  const effectiveHitLimit =
    markHitLimit ||
    Boolean(parsedBundle?.short?.suggestHitLimit) ||
    (activeTab === "short" && shortQuotaDraft === 0);

  const shortHoursValue = account
    ? Math.round((account.shortRule.durationMinutes / 60) * 10) / 10
    : 5;
  const shortHoursLabel = `${shortHoursValue}${locale === "id" ? "j" : "h"}`;
  const weeklyDaysLabel = `${account?.weeklyRule.durationDays ?? 7}${locale === "id" ? "h" : "d"}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;

    if (parsedBundle) {
      onApplySmartBundle(account.id, parsedBundle, hitLimitTouched && markHitLimit);
      onClose();
      return;
    }

    if (activeTab === "weekly") {
      if (weeklyDateTime) {
        const parsed = new Date(weeklyDateTime);
        if (!Number.isNaN(parsed.getTime())) {
          onApplyPlatformReset(
            account.id,
            parsed,
            "weekly",
            weeklyQuotaDraft === 0,
            weeklyQuotaTouched ? weeklyQuotaDraft : undefined,
          );
        }
      } else if (weeklyQuotaTouched) {
        onUpdateQuota(account.id, "weekly", weeklyQuotaDraft);
      }
      onClose();
      return;
    }

    const quotaArg = shortQuotaTouched ? shortQuotaDraft : undefined;
    const submitNow = new Date();
    if (manualStartTime) {
      const parsedClock = parseClockHHMM(manualStartTime);
      if (parsedClock) {
        const startedAt = new Date(submitNow.getTime());
        startedAt.setHours(parsedClock.hours, parsedClock.minutes, 0, 0);
        if (startedAt.getTime() > submitNow.getTime()) {
          startedAt.setDate(startedAt.getDate() - 1);
        }
        onStartFromTime(account.id, startedAt, effectiveHitLimit, quotaArg);
        onClose();
        return;
      }
    }

    // If a short window is already active and the user did not pick a new start time,
    // preserve the running reset clock and apply only the `% left` / Hit Limit update.
    if (hasActiveShortWindow && offsetMinutes === null) {
      const clearHitLimit = hitLimitTouched && !effectiveHitLimit;
      if (shortQuotaTouched) {
        onUpdateQuota(account.id, "short", shortQuotaDraft, { clearHitLimit });
      } else if (hitLimitTouched) {
        onUpdateQuota(account.id, "short", effectiveHitLimit ? 0 : null, {
          clearHitLimit,
        });
      }
      onClose();
      return;
    }

    const startedAt = new Date(
      submitNow.getTime() - (offsetMinutes ?? 0) * 60 * 1000,
    );
    onStartFromTime(account.id, startedAt, effectiveHitLimit, quotaArg);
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
        <div className="flex flex-col gap-3.5 px-4 py-4 sm:px-5">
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
            quotaBundle={parsedBundle}
            locale={locale}
            label={dict.smartPasteLabel}
            placeholder={dict.smartPastePlaceholder}
            matchedLabel={dict.smartPasteMatched}
            scopeShortLabel={shortHoursLabel}
            scopeWeeklyLabel={weeklyDaysLabel}
            quotaLeftSuffix={dict.quotaLeftSuffix}
            convertedFromPrefix={dict.quotaConvertedFromPrefix}
            convertedUsedSuffix={dict.quotaConvertedUsedSuffix}
            clearLabel={dict.smartPasteClear}
            multiline
          />

          <div
            className={`flex flex-col gap-3.5 transition-opacity ${
              parsedBundle
                ? "opacity-55 hover:opacity-90 focus-within:opacity-100"
                : ""
            }`}
          >
            {activeTab === "short" ? (
              <>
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
                  onChangeHitLimit={(checked) => {
                    setMarkHitLimit(checked);
                    setHitLimitTouched(true);
                    if (checked) {
                      setShortQuotaDraft(0);
                      setShortQuotaTouched(true);
                    } else if (shortQuotaDraft === 0) {
                      setShortQuotaDraft(null);
                      setShortQuotaTouched(true);
                    }
                  }}
                />

                <div className="flex flex-col gap-1.5 border-t border-border/70 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">
                      {dict.quotaOptionalLabel} ({shortHoursLabel})
                    </span>
                    {shortQuotaDraft !== null ? (
                      <span className="nr-tabular font-mono text-xs font-semibold text-accent">
                        {shortQuotaDraft}% {dict.quotaLeftSuffix}
                      </span>
                    ) : null}
                  </div>
                  <QuotaPresetInput
                    currentPct={shortQuotaDraft}
                    leftSuffix={dict.quotaLeftSuffix}
                    customPlaceholder={dict.quotaOptionalPlaceholder}
                    applyLabel={tQ.applyCustom}
                    clearLabel={dict.quotaClearButton}
                    showClear={shortQuotaDraft !== null}
                    nestedInForm
                    onSelectPct={(pct) => {
                      setShortQuotaDraft(pct);
                      setShortQuotaTouched(true);
                      setPasteText("");
                      if (pct === 0) setMarkHitLimit(true);
                      else if (markHitLimit) setMarkHitLimit(false);
                    }}
                    onClear={() => {
                      setShortQuotaDraft(null);
                      setShortQuotaTouched(true);
                    }}
                  />
                </div>
              </>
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

                <div className="flex flex-col gap-1.5 border-t border-border/70 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">
                      {dict.quotaOptionalLabel} ({weeklyDaysLabel})
                    </span>
                    {weeklyQuotaDraft !== null ? (
                      <span className="nr-tabular font-mono text-xs font-semibold text-accent">
                        {weeklyQuotaDraft}% {dict.quotaLeftSuffix}
                      </span>
                    ) : null}
                  </div>
                  <QuotaPresetInput
                    currentPct={weeklyQuotaDraft}
                    leftSuffix={dict.quotaLeftSuffix}
                    customPlaceholder={dict.quotaOptionalPlaceholder}
                    applyLabel={tQ.applyCustom}
                    clearLabel={dict.quotaClearButton}
                    showClear={weeklyQuotaDraft !== null}
                    nestedInForm
                    onSelectPct={(pct) => {
                      setWeeklyQuotaDraft(pct);
                      setWeeklyQuotaTouched(true);
                      setPasteText("");
                    }}
                    onClear={() => {
                      setWeeklyQuotaDraft(null);
                      setWeeklyQuotaTouched(true);
                    }}
                  />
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
