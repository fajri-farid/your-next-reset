"use client";

import { useId, useMemo, useState } from "react";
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
  buildTomorrowMorning,
  SpecialResetDateTimeField,
  SpecialResetFooterFields,
  SpecialResetScopePicker,
  SpecialResetTabs,
} from "@/features/tracker/components/SpecialResetFormPrimitives";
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
    ? pruneExpiredBonusResets(account.bonusResets, now).toSorted((a, b) => {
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

  const parsedPaste = useMemo(
    () => (pasteText.trim() ? parsePlatformResetText(pasteText, now) : null),
    [pasteText, now],
  );

  const handlePasteChange = (nextText: string) => {
    setPasteText(nextText);
    const parsed = nextText.trim() ? parsePlatformResetText(nextText, now) : null;
    if (!parsed) return;
    const formatted = toDateTimeLocalValue(parsed.resetsAt);
    if (mode === "scheduled") setScheduledValue(formatted);
    else setExpiresValue(formatted);
    setTimeError(null);
  };

  if (!account) return null;

  const applyScheduledPreset = (date: Date) => {
    setScheduledValue(toDateTimeLocalValue(date));
    setPasteText("");
    setTimeError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTimeError(null);
    const submitNowMs = Date.now();
    if (mode === "scheduled") {
      const parsed = new Date(scheduledValue);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= submitNowMs) {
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
        (Number.isNaN(parsedExp.getTime()) || parsedExp.getTime() <= submitNowMs)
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
        <SpecialResetTabs
          ariaLabel={t.bonusModalTitle}
          activeTab={activeTab}
          listLabel={t.tabList}
          addLabel={t.tabAdd}
          count={entries.length}
          maxCount={MAX_ACCOUNT_BONUS_RESETS}
          onChange={setActiveTab}
        />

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
            <p className="text-xs leading-relaxed text-ink-muted">{t.bonusHint}</p>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink">{t.kindLabel}</span>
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
              <span className="text-xs font-semibold text-ink">{t.modeLabel}</span>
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
                {mode === "scheduled" ? t.modeScheduledHelp : t.modeOnDemandHelp}
              </p>
            </div>

            <SpecialResetScopePicker
              label={t.scopeLabel}
              scope={scope}
              labels={{ both: t.scopeBoth, short: t.scopeShort, weekly: t.scopeWeekly }}
              onChange={setScope}
            />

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
              <SpecialResetDateTimeField
                id={scheduledId}
                label={t.scheduledAtLabel}
                value={scheduledValue}
                required
                error={timeError}
                presets={[
                  {
                    label: t.in5Hours,
                    onSelect: () =>
                      applyScheduledPreset(new Date(Date.now() + 5 * 60 * 60 * 1000)),
                  },
                  {
                    label: t.tomorrowMorning,
                    onSelect: () => applyScheduledPreset(buildTomorrowMorning(new Date())),
                  },
                  {
                    label: t.in24Hours,
                    onSelect: () =>
                      applyScheduledPreset(new Date(Date.now() + 24 * 60 * 60 * 1000)),
                  },
                ]}
                onChange={(val) => {
                  setScheduledValue(val);
                  setPasteText("");
                  setTimeError(null);
                }}
              />
            ) : (
              <SpecialResetDateTimeField
                id={expiresId}
                label={t.expiresAtLabel}
                value={expiresValue}
                error={timeError}
                onChange={(val) => {
                  setExpiresValue(val);
                  setPasteText("");
                  setTimeError(null);
                }}
              />
            )}

            <SpecialResetFooterFields
              labelInputId={labelId}
              labelTitle={t.labelOptional}
              labelPlaceholder={t.bonusLabelPlaceholder}
              labelValue={label}
              isAtLimit={isAtLimit}
              limitAlertText={t.bonusLimitAlert}
              submitLabel={t.addBonusButton}
              onChangeLabel={setLabel}
            />
          </form>
        )}
      </div>
    </Dialog>
  );
}
