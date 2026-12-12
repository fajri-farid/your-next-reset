"use client";

import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import {
  clampRemainingPct,
  QUOTA_QUICK_PRESETS,
} from "@/features/tracker/engine/quota-remaining";

interface QuotaPresetInputProps {
  currentPct: number | null;
  leftSuffix: string;
  customPlaceholder: string;
  applyLabel: string;
  clearLabel: string;
  onSelectPct: (pct: number) => void;
  onClear?: () => void;
  showClear?: boolean;
  /**
   * When `true`, renders inside a parent modal `<form>` with live-bound custom input
   * so typing a percentage and pressing the modal's Save button always commits it.
   */
  nestedInForm?: boolean;
  inputId?: string;
}

/**
 * Shared 1-tap remaining-quota (`% left`) selector offering 6 preset chips
 * (`100%` down to `0%`) and an optional exact integer input (`0..100`).
 */
export function QuotaPresetInput({
  currentPct,
  leftSuffix,
  customPlaceholder,
  applyLabel,
  clearLabel,
  onSelectPct,
  onClear,
  showClear = false,
  nestedInForm = false,
  inputId,
}: QuotaPresetInputProps) {
  const [standaloneDraft, setStandaloneDraft] = useState("");

  const commitStandaloneDraft = () => {
    const trimmed = standaloneDraft.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) return;
    onSelectPct(clampRemainingPct(parsed));
    setStandaloneDraft("");
  };

  const handleNestedInputChange = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === "") {
      onClear?.();
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
      onSelectPct(clampRemainingPct(parsed));
    }
  };

  const getChipTone = (preset: number, selected: boolean) => {
    if (selected) {
      if (preset <= 15) {
        return "border-status-limit bg-status-limit/18 text-status-limit";
      }
      if (preset <= 35) {
        return "border-status-soon bg-status-soon/18 text-status-soon";
      }
      return "border-status-ready bg-status-ready/18 text-status-ready";
    }
    return "border-border bg-surface-muted text-ink-muted hover:border-border-strong hover:text-ink";
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-1.5">
        {QUOTA_QUICK_PRESETS.map((preset) => {
          const selected = currentPct === preset;
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                onSelectPct(preset);
              }}
              className={`nr-tabular rounded-lg border px-2 py-1.5 font-mono text-xs font-semibold transition-colors ${getChipTone(preset, selected)}`}
            >
              {preset}%
            </button>
          );
        })}
      </div>

      {nestedInForm ? (
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={1}
              value={currentPct !== null ? String(currentPct) : ""}
              onChange={(e) => handleNestedInputChange(e.target.value)}
              placeholder={customPlaceholder}
              aria-label={leftSuffix}
              className="nr-tabular w-full rounded-lg border border-border bg-canvas py-1.5 pr-7 pl-2.5 font-mono text-xs text-ink placeholder:text-ink-muted/70"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center font-mono text-xs text-ink-muted"
            >
              %
            </span>
          </div>
          {showClear && onClear ? (
            <button
              type="button"
              onClick={onClear}
              title={clearLabel}
              aria-label={clearLabel}
              className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-elevated text-ink-muted transition-colors hover:border-status-limit/45 hover:bg-status-limit/12 hover:text-status-limit"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitStandaloneDraft();
          }}
        >
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <input
                id={inputId}
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                step={1}
                value={standaloneDraft}
                onChange={(e) => setStandaloneDraft(e.target.value)}
                placeholder={customPlaceholder}
                aria-label={leftSuffix}
                className="nr-tabular w-full rounded-lg border border-border bg-canvas py-1.5 pr-7 pl-2.5 font-mono text-xs text-ink placeholder:text-ink-muted/70"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center font-mono text-xs text-ink-muted"
              >
                %
              </span>
            </div>
            <button
              type="submit"
              disabled={standaloneDraft.trim() === ""}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-45"
            >
              <Check className="size-3.5" aria-hidden="true" />
              <span>{applyLabel}</span>
            </button>
            {showClear && onClear ? (
              <button
                type="button"
                onClick={onClear}
                title={clearLabel}
                aria-label={clearLabel}
                className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-elevated text-ink-muted transition-colors hover:border-status-limit/45 hover:bg-status-limit/12 hover:text-status-limit"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </form>
      )}
    </div>
  );
}
