"use client";

import { useId, useMemo, useState } from "react";
import { AlertTriangle, List, Plus } from "lucide-react";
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

const SCOPE_OPTIONS: ResetImpactScope[] = ["both", "short", "weekly"];

function buildTomorrowMorning(now: Date): Date {
  const next = new Date(now.getTime());
  next.setDate(next.getDate() + 1);
  next.setHours(7, 0, 0, 0);
  return next;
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

  const events = pruneExpiredGlobalResets(globalResets, now).sort((a, b) => {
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

  const parsedPaste = useMemo(() => {
    if (!pasteText.trim()) return null;
    return parsePlatformResetText(pasteText, now);
  }, [pasteText, now]);

  const handlePasteChange = (nextText: string) => {
    setPasteText(nextText);
    const parsed = nextText.trim() ? parsePlatformResetText(nextText, now) : null;
    if (parsed) {
      setDateTimeValue(toDateTimeLocalValue(parsed.resetsAt));
      setTimeError(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTimeError(null);
    const parsed = new Date(dateTimeValue);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= now.getTime()) {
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

  const getScopeLabel = (s: ResetImpactScope) =>
    s === "both" ? t.scopeBoth : s === "short" ? t.scopeShort : t.scopeWeekly;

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
        <div
          role="tablist"
          aria-label={t.globalModalTitle}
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
              {t.tabList} ({events.length}/{MAX_GLOBAL_RESETS})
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

            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={dateInputId}
                  className="text-xs font-semibold text-ink"
                >
                  {t.dateTimeLabel}
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDateTimeValue(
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
                      setDateTimeValue(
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
                id={dateInputId}
                type="datetime-local"
                required
                value={dateTimeValue}
                onChange={(e) => {
                  setDateTimeValue(e.target.value);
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

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={labelInputId}
                className="text-xs font-semibold text-ink"
              >
                {t.labelOptional}
              </label>
              <input
                id={labelInputId}
                type="text"
                maxLength={40}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={t.globalLabelPlaceholder}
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
                <span>{t.globalLimitAlert}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isAtLimit}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{t.addGlobalButton}</span>
            </button>
          </form>
        )}
      </div>
    </Dialog>
  );
}
