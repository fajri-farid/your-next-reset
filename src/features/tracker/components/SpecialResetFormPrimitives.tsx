"use client";

import { AlertTriangle, List, Plus } from "lucide-react";
import type { ResetImpactScope } from "@/features/accounts/types";

export const RESET_SCOPE_OPTIONS: readonly ResetImpactScope[] = [
  "both",
  "short",
  "weekly",
];

/** Returns tomorrow at 07:00 local time as a sensible default special-reset preset. */
export function buildTomorrowMorning(now: Date): Date {
  const next = new Date(now.getTime());
  next.setDate(next.getDate() + 1);
  next.setHours(7, 0, 0, 0);
  return next;
}

interface SpecialResetTabsProps {
  ariaLabel: string;
  activeTab: "list" | "add";
  listLabel: string;
  addLabel: string;
  count: number;
  maxCount: number;
  onChange: (tab: "list" | "add") => void;
}

/** Shared Saved / Add tab switcher used by Global Reset and Bonus/Voucher Reset modals. */
export function SpecialResetTabs({
  ariaLabel,
  activeTab,
  listLabel,
  addLabel,
  count,
  maxCount,
  onChange,
}: SpecialResetTabsProps) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface-muted p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "list"}
        onClick={() => onChange("list")}
        className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
          activeTab === "list"
            ? "bg-accent text-accent-ink"
            : "text-ink-muted hover:text-ink"
        }`}
      >
        <List className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          {listLabel} ({count}/{maxCount})
        </span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "add"}
        onClick={() => onChange("add")}
        className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
          activeTab === "add"
            ? "bg-accent text-accent-ink"
            : "text-ink-muted hover:text-ink"
        }`}
      >
        <Plus className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{addLabel}</span>
      </button>
    </div>
  );
}

interface SpecialResetScopePickerProps {
  label: string;
  scope: ResetImpactScope;
  labels: Record<ResetImpactScope, string>;
  onChange: (scope: ResetImpactScope) => void;
}

/** Shared 3-way scope picker (`7d + 5h`, `5h only`, `7d only`) for special resets. */
export function SpecialResetScopePicker({
  label,
  scope,
  labels,
  onChange,
}: SpecialResetScopePickerProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-ink">{label}</span>
      <div className="grid grid-cols-3 gap-2">
        {RESET_SCOPE_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            aria-pressed={scope === opt}
            onClick={() => onChange(opt)}
            className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              scope === opt
                ? "border-accent bg-accent text-accent-ink"
                : "border-border bg-surface-elevated text-ink-muted hover:border-border-strong hover:text-ink"
            }`}
          >
            {labels[opt]}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface QuickTimePreset {
  label: string;
  onSelect: () => void;
}

interface SpecialResetDateTimeFieldProps {
  id: string;
  label: string;
  value: string;
  required?: boolean;
  error: string | null;
  presets?: readonly QuickTimePreset[];
  onChange: (value: string) => void;
}

/** Shared datetime-local input with optional quick time chips and validation error alert. */
export function SpecialResetDateTimeField({
  id,
  label,
  value,
  required = false,
  error,
  presets,
  onChange,
}: SpecialResetDateTimeFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-ink">
          {label}
        </label>
        {presets && presets.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={preset.onSelect}
                className="inline-flex h-6 cursor-pointer items-center rounded-md border border-border bg-surface-muted px-2 text-[11px] font-semibold whitespace-nowrap text-ink-muted transition-colors hover:text-ink"
              >
                {preset.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <input
        id={id}
        type="datetime-local"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 max-w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-ink"
      />
      {error ? (
        <p role="alert" className="text-xs text-status-limit">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface SpecialResetFooterFieldsProps {
  labelInputId: string;
  labelTitle: string;
  labelPlaceholder: string;
  labelValue: string;
  isAtLimit: boolean;
  limitAlertText: string;
  submitLabel: string;
  onChangeLabel: (value: string) => void;
}

/** Shared optional note field, capacity alert, and submit button for special reset forms. */
export function SpecialResetFooterFields({
  labelInputId,
  labelTitle,
  labelPlaceholder,
  labelValue,
  isAtLimit,
  limitAlertText,
  submitLabel,
  onChangeLabel,
}: SpecialResetFooterFieldsProps) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={labelInputId} className="text-xs font-semibold text-ink">
          {labelTitle}
        </label>
        <input
          id={labelInputId}
          type="text"
          maxLength={40}
          value={labelValue}
          onChange={(e) => onChangeLabel(e.target.value)}
          placeholder={labelPlaceholder}
          className="w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70"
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
          <span>{limitAlertText}</span>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={isAtLimit}
        className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
      >
        <Plus className="size-3.5" aria-hidden="true" />
        <span>{submitLabel}</span>
      </button>
    </>
  );
}
