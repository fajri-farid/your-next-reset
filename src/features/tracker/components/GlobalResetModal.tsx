"use client";

import { useId, useMemo, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type {
  GlobalResetEvent,
  GlobalResetTarget,
  ProviderId,
  ResetImpactScope,
} from "@/features/accounts/types";
import { GlobalResetList } from "@/features/tracker/components/GlobalResetList";
import { SmartPasteInput } from "@/features/tracker/components/SmartPasteInput";
import {
  buildTomorrowMorning,
  SpecialResetDateTimeField,
  SpecialResetFooterFields,
  SpecialResetScopePicker,
  SpecialResetTabs,
} from "@/features/tracker/components/SpecialResetFormPrimitives";
import {
  MAX_GLOBAL_RESETS,
  pruneExpiredGlobalResets,
} from "@/features/tracker/engine/effective-reset";
import { parsePlatformResetText } from "@/features/tracker/engine/smart-paste";
import type { GlobalResetDraftInput } from "@/hooks/bonus-reset-transitions";
import { getDictionary, type Locale } from "@/lib/i18n";
import { toDateTimeLocalValue } from "@/lib/time/format";

interface GlobalResetModalProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  now: Date;
  availableProviders: readonly ProviderId[];
  defaultProvider: ProviderId | null;
  globalResets: readonly GlobalResetEvent[] | undefined;
  onAddGlobalReset: (draft: GlobalResetDraftInput) => void;
  onDeleteGlobalReset: (eventId: string) => void;
}

/**
 * Two-tab modal separating Saved Global Resets (view-first when entries exist)
 * from the Add Global Reset form so quick inspection stays compact on mobile & desktop.
 */
export function GlobalResetModal({
  open,
  onClose,
  locale,
  now,
  availableProviders,
  defaultProvider,
  globalResets,
  onAddGlobalReset,
  onDeleteGlobalReset,
}: GlobalResetModalProps) {
  const dict = getDictionary(locale);
  const t = dict.specialResets;
  const tQuick = dict.quickModal;
  const dateInputId = useId();
  const labelInputId = useId();

  const events = pruneExpiredGlobalResets(globalResets, now).toSorted((a, b) => {
    const aPast = new Date(a.resetsAt).getTime() <= now.getTime() ? 1 : 0;
    const bPast = new Date(b.resetsAt).getTime() <= now.getTime() ? 1 : 0;
    if (aPast !== bPast) return aPast - bPast;
    return new Date(a.resetsAt).getTime() - new Date(b.resetsAt).getTime();
  });
  const isAtLimit = events.length >= MAX_GLOBAL_RESETS;

  const targetOptions: GlobalResetTarget[] = [...availableProviders, "all"];
  const initialTarget: GlobalResetTarget =
    defaultProvider && availableProviders.includes(defaultProvider)
      ? defaultProvider
      : (availableProviders[0] ?? "all");

  const [activeTab, setActiveTab] = useState<"list" | "add">(() =>
    events.length > 0 ? "list" : "add",
  );
  const [target, setTarget] = useState<GlobalResetTarget>(initialTarget);
  const [scope, setScope] = useState<ResetImpactScope>("both");
  const [dateTimeValue, setDateTimeValue] = useState<string>(() =>
    toDateTimeLocalValue(buildTomorrowMorning(now)),
  );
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
    if (parsed) {
      setDateTimeValue(toDateTimeLocalValue(parsed.resetsAt));
      setTimeError(null);
    }
  };

  const applyPreset = (date: Date) => {
    setDateTimeValue(toDateTimeLocalValue(date));
    setPasteText("");
    setTimeError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTimeError(null);
    const parsed = new Date(dateTimeValue);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      setTimeError(t.futureTimeError);
      return;
    }
    onAddGlobalReset({
      target,
      scope,
      resetsAt: parsed,
      label: label.trim() || null,
    });
    setLabel("");
    setPasteText("");
    setActiveTab("list");
  };

  const getTargetLabel = (tg: GlobalResetTarget) =>
    tg === "all" ? t.targetAll : PROVIDER_PRESETS[tg].displayName;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.globalModalTitle}
      closeLabel={t.close}
    >
      <div className="flex flex-col gap-4 px-4 py-4 sm:px-5 sm:py-5">
        <SpecialResetTabs
          ariaLabel={t.globalModalTitle}
          activeTab={activeTab}
          listLabel={t.tabList}
          addLabel={t.tabAdd}
          count={events.length}
          maxCount={MAX_GLOBAL_RESETS}
          onChange={setActiveTab}
        />

        {activeTab === "list" ? (
          <GlobalResetList
            events={events}
            now={now}
            locale={locale}
            isAtLimit={isAtLimit}
            onRequestAdd={() => setActiveTab("add")}
            onDelete={onDeleteGlobalReset}
          />
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <p className="text-xs leading-relaxed text-ink-muted">
              {t.globalHint}
            </p>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink">
                {t.targetLabel}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {targetOptions.map((opt) => {
                  const spanFull = targetOptions.length === 3 && opt === "all";
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={target === opt}
                      onClick={() => setTarget(opt)}
                      className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                        spanFull ? "col-span-2" : ""
                      } ${
                        target === opt
                          ? "border-accent bg-accent text-accent-ink"
                          : "border-border bg-surface-elevated text-ink-muted hover:border-border-strong hover:text-ink"
                      }`}
                    >
                      {getTargetLabel(opt)}
                    </button>
                  );
                })}
              </div>
            </div>

            <SpecialResetScopePicker
              label={t.scopeLabel}
              scope={scope}
              labels={{
                both: t.scopeBoth,
                short: t.scopeShort,
                weekly: t.scopeWeekly,
              }}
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

            <SpecialResetDateTimeField
              id={dateInputId}
              label={t.dateTimeLabel}
              value={dateTimeValue}
              required
              error={timeError}
              presets={[
                {
                  label: t.tomorrowMorning,
                  onSelect: () => applyPreset(buildTomorrowMorning(new Date())),
                },
                {
                  label: t.in24Hours,
                  onSelect: () =>
                    applyPreset(new Date(Date.now() + 24 * 60 * 60 * 1000)),
                },
              ]}
              onChange={(val) => {
                setDateTimeValue(val);
                setPasteText("");
                setTimeError(null);
              }}
            />

            <SpecialResetFooterFields
              labelInputId={labelInputId}
              labelTitle={t.labelOptional}
              labelPlaceholder={t.globalLabelPlaceholder}
              labelValue={label}
              isAtLimit={isAtLimit}
              limitAlertText={t.globalLimitAlert}
              submitLabel={t.addGlobalButton}
              onChangeLabel={setLabel}
            />
          </form>
        )}
      </div>
    </Dialog>
  );
}
