"use client";

import { useId, useMemo, useState } from "react";
import { AlertTriangle, List, Plus } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import type {
  AccountConfig,
  BonusResetKind,
  BonusResetMode,
  ResetImpactScope,
} from "@/features/accounts/types";
import { AccountBonusResetList } from "@/features/tracker/components/AccountBonusResetList";
import { SmartPasteInput } from "@/features/tracker/components/SmartPasteInput";
import {
  MAX_ACCOUNT_BONUS_RESETS,
  pruneExpiredBonusResets,
} from "@/features/tracker/engine/effective-reset";
import { parsePlatformResetText } from "@/features/tracker/engine/smart-paste";
import type { AccountBonusResetDraftInput } from "@/hooks/bonus-reset-transitions";
import { getDictionary, type Locale } from "@/lib/i18n";
import { toDateTimeLocalValue } from "@/lib/time/format";

interface AccountBonusResetModalProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  now: Date;
  account: AccountConfig | null;
  onAddBonusReset: (
    accountId: string,
    draft: AccountBonusResetDraftInput,
  ) => void;
  onMarkUsed: (accountId: string, bonusId: string) => void;
  onDeleteBonusReset: (accountId: string, bonusId: string) => void;
}

const SCOPE_OPTIONS: ResetImpactScope[] = ["both", "short", "weekly"];

function buildTomorrowMorning(now: Date): Date {
  const next = new Date(now.getTime());
  next.setDate(next.getDate() + 1);
  next.setHours(7, 0, 0, 0);
  return next;
}

/**
 * Two-tab per-account modal separating Saved Banked & Voucher entries (view-first
 * when items exist) from the Add form so users can scan or mark entries used cleanly.
 */
export function AccountBonusResetModal({
  open,
  onClose,
  locale,
  now,
  account,
  onAddBonusReset,
  onMarkUsed,
  onDeleteBonusReset,
}: AccountBonusResetModalProps) {
  const dict = getDictionary(locale);
  const t = dict.specialResets;
  const tQuick = dict.quickModal;
  const scheduledId = useId();
  const expiresId = useId();
  const labelId = useId();

  const entries = account
    ? pruneExpiredBonusResets(account.bonusResets, now).sort((a, b) => {
        const getStatusRank = (item: typeof a) => {
          if (item.usedAt) return 2;
          const raw =
            item.mode === "scheduled" ? item.scheduledAt : item.expiresAt;
          if (raw && new Date(raw).getTime() <= now.getTime()) return 1;
          return 0;
        };
        const rankDiff = getStatusRank(a) - getStatusRank(b);
        if (rankDiff !== 0) return rankDiff;
        const aTime =
          (a.mode === "scheduled" ? a.scheduledAt : a.expiresAt) ?? "";
        const bTime =
          (b.mode === "scheduled" ? b.scheduledAt : b.expiresAt) ?? "";
        if (!aTime && !bTime) return 0;
        if (!aTime) return 1;
        if (!bTime) return -1;
        return new Date(aTime).getTime() - new Date(bTime).getTime();
      })
    : [];
  const isAtLimit = entries.length >= MAX_ACCOUNT_BONUS_RESETS;

  const [activeTab, setActiveTab] = useState<"list" | "add">(() =>
    entries.length > 0 ? "list" : "add",
  );
  const [kind, setKind] = useState<BonusResetKind>("voucher");
  const [mode, setMode] = useState<BonusResetMode>("scheduled");
  const [scope, setScope] = useState<ResetImpactScope>("both");
  const [scheduledValue, setScheduledValue] = useState<string>(() =>
    toDateTimeLocalValue(new Date(now.getTime() + 24 * 60 * 60 * 1000)),
  );
  const [expiresValue, setExpiresValue] = useState<string>("");
  const [label, setLabel] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [timeError, setTimeError] = useState<string | null>(null);

  const parsedPaste = useMemo(() => {
    if (!pasteText.trim()) return null;
    return parsePlatformResetText(pasteText, now);
  }, [pasteText, now]);

  const handlePasteChange = (nextText: string) => {
    setPasteText(nextText);
    const parsed = nextText.trim() ? parsePlatformResetText(nextText, now) : null;
    if (parsed) {
      const formatted = toDateTimeLocalValue(parsed.resetsAt);
      if (mode === "scheduled") {
        setScheduledValue(formatted);
      } else {
        setExpiresValue(formatted);
      }
      setTimeError(null);
    }
  };

  if (!account) return null;

  const getScopeLabel = (s: ResetImpactScope) =>
    s === "both" ? t.scopeBoth : s === "short" ? t.scopeShort : t.scopeWeekly;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTimeError(null);
    if (mode === "scheduled") {
      const parsed = new Date(scheduledValue);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= now.getTime()) {
        setTimeError(t.futureTimeError);
        return;
      }
      onAddBonusReset(account.id, {
        kind,
        mode,
        scope,
        scheduledAt: parsed,
        label: label.trim() || null,
      });
    } else {
      const parsedExp = expiresValue ? new Date(expiresValue) : null;
      if (
        parsedExp &&
        (Number.isNaN(parsedExp.getTime()) ||
          parsedExp.getTime() <= now.getTime())
      ) {
        setTimeError(t.futureTimeError);
        return;
      }
      onAddBonusReset(account.id, {
        kind,
        mode,
        scope,
        expiresAt: parsedExp,
        label: label.trim() || null,
      });
    }
    setLabel("");
    setExpiresValue("");
    setPasteText("");
    setActiveTab("list");
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`${t.bonusModalTitle} · ${account.label}`}
      closeLabel={t.close}
    >
      <div className="flex flex-col gap-4 px-4 py-4 sm:px-5 sm:py-5">
        <div
          role="tablist"
          aria-label={t.bonusModalTitle}
          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "list"}
            onClick={() => setActiveTab("list")}
            className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === "list"
                ? "bg-accent text-accent-ink"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <List className="size-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t.tabList} ({entries.length}/{MAX_ACCOUNT_BONUS_RESETS})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "add"}
            onClick={() => setActiveTab("add")}
            className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === "add"
                ? "bg-accent text-accent-ink"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Plus className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t.tabAdd}</span>
          </button>
        </div>

        {activeTab === "list" ? (
          <AccountBonusResetList
            entries={entries}
            now={now}
            locale={locale}
            isAtLimit={isAtLimit}
            onRequestAdd={() => setActiveTab("add")}
            onMarkUsed={(bonusId) => onMarkUsed(account.id, bonusId)}
            onDelete={(bonusId) => onDeleteBonusReset(account.id, bonusId)}
          />
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <p className="text-xs leading-relaxed text-ink-muted">
              {t.bonusHint}
            </p>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink">
                {t.kindLabel}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(["voucher", "banked"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={kind === k}
                    onClick={() => setKind(k)}
                    className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                      kind === k
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-border bg-surface-elevated text-ink-muted hover:border-border-strong hover:text-ink"
                    }`}
                  >
                    {k === "voucher" ? t.kindVoucher : t.kindBanked}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink">
                {t.modeLabel}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(["scheduled", "on-demand"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mode === m}
                    onClick={() => {
                      setMode(m);
                      setPasteText("");
                      setTimeError(null);
                    }}
                    className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      mode === m
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-border bg-surface-elevated text-ink-muted hover:border-border-strong hover:text-ink"
                    }`}
                  >
                    {m === "scheduled" ? t.modeScheduled : t.modeOnDemand}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-ink-muted">
                {mode === "scheduled"
                  ? t.modeScheduledHelp
                  : t.modeOnDemandHelp}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink">
                {t.scopeLabel}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {SCOPE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={scope === opt}
                    onClick={() => setScope(opt)}
                    className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      scope === opt
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-border bg-surface-elevated text-ink-muted hover:border-border-strong hover:text-ink"
                    }`}
                  >
                    {getScopeLabel(opt)}
                  </button>
                ))}
              </div>
            </div>

            <SmartPasteInput
              value={pasteText}
              onChange={handlePasteChange}
              parsed={parsedPaste}
              locale={locale}
              label={tQuick.smartPasteLabel}
              placeholder={t.smartPastePlaceholder}
              matchedLabel={tQuick.smartPasteMatched}
              showScope={false}
            />

            {mode === "scheduled" ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={scheduledId}
                    className="text-xs font-semibold text-ink"
                  >
                    {t.scheduledAtLabel}
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setScheduledValue(
                          toDateTimeLocalValue(
                            new Date(now.getTime() + 5 * 60 * 60 * 1000),
                          ),
                        );
                        setPasteText("");
                        setTimeError(null);
                      }}
                      className="inline-flex h-6 cursor-pointer items-center rounded-md border border-border bg-surface-muted px-2 text-[11px] font-semibold whitespace-nowrap text-ink-muted transition-colors hover:text-ink"
                    >
                      {t.in5Hours}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduledValue(
                          toDateTimeLocalValue(buildTomorrowMorning(now)),
                        );
                        setPasteText("");
                        setTimeError(null);
                      }}
                      className="inline-flex h-6 cursor-pointer items-center rounded-md border border-border bg-surface-muted px-2 text-[11px] font-semibold whitespace-nowrap text-ink-muted transition-colors hover:text-ink"
                    >
                      {t.tomorrowMorning}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduledValue(
                          toDateTimeLocalValue(
                            new Date(now.getTime() + 24 * 60 * 60 * 1000),
                          ),
                        );
                        setPasteText("");
                        setTimeError(null);
                      }}
                      className="inline-flex h-6 cursor-pointer items-center rounded-md border border-border bg-surface-muted px-2 text-[11px] font-semibold whitespace-nowrap text-ink-muted transition-colors hover:text-ink"
                    >
                      {t.in24Hours}
                    </button>
                  </div>
                </div>
                <input
                  id={scheduledId}
                  type="datetime-local"
                  required
                  value={scheduledValue}
                  onChange={(e) => {
                    setScheduledValue(e.target.value);
                    setPasteText("");
                    setTimeError(null);
                  }}
                  className="nr-input w-full min-w-0 max-w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-ink"
                />
                {timeError ? (
                  <p role="alert" className="text-xs text-status-limit">
                    {timeError}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={expiresId}
                  className="text-xs font-semibold text-ink"
                >
                  {t.expiresAtLabel}
                </label>
                <input
                  id={expiresId}
                  type="datetime-local"
                  value={expiresValue}
                  onChange={(e) => {
                    setExpiresValue(e.target.value);
                    setPasteText("");
                    setTimeError(null);
                  }}
                  className="nr-input w-full min-w-0 max-w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-ink"
                />
                {timeError ? (
                  <p role="alert" className="text-xs text-status-limit">
                    {timeError}
                  </p>
                ) : null}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={labelId}
                className="text-xs font-semibold text-ink"
              >
                {t.labelOptional}
              </label>
              <input
                id={labelId}
                type="text"
                maxLength={40}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={t.bonusLabelPlaceholder}
                className="nr-input w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70"
              />
            </div>

            {isAtLimit ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-status-limit/45 bg-status-limit/12 px-3 py-2.5 text-xs text-ink"
              >
                <AlertTriangle
                  className="mt-0.5 size-3.5 shrink-0 text-status-limit"
                  aria-hidden="true"
                />
                <span>{t.bonusLimitAlert}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isAtLimit}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{t.addBonusButton}</span>
            </button>
          </form>
        )}
      </div>
    </Dialog>
  );
}
