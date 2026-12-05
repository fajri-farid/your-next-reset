"use client";

import { ChevronDown } from "lucide-react";
import { SwitchRow } from "@/components/ui/SwitchRow";
import type { RoundingMode, WindowTriggerMode } from "@/features/accounts/types";
import type { Dictionary } from "@/lib/i18n";

interface AccountAdvancedRulesProps {
  dict: Dictionary["accountModal"];
  shortHours: string;
  onChangeShortHours: (value: string) => void;
  rounding: RoundingMode;
  onChangeRounding: (value: RoundingMode) => void;
  triggerMode: WindowTriggerMode;
  onChangeTriggerMode: (value: WindowTriggerMode) => void;
  weeklyEnabled: boolean;
  onChangeWeeklyEnabled: (value: boolean) => void;
  launcherUrl: string;
  onChangeLauncherUrl: (value: string) => void;
  urlError: boolean;
}

/**
 * Collapsible advanced account rule controls (custom duration, rounding, trigger behavior,
 * weekly tracking toggle, and HTTPS launcher URL) kept behind progressive disclosure.
 */
export function AccountAdvancedRules({
  dict,
  shortHours,
  onChangeShortHours,
  rounding,
  onChangeRounding,
  triggerMode,
  onChangeTriggerMode,
  weeklyEnabled,
  onChangeWeeklyEnabled,
  launcherUrl,
  onChangeLauncherUrl,
  urlError,
}: AccountAdvancedRulesProps) {
  return (
    <details
      open={urlError || undefined}
      className="group rounded-lg border border-border bg-surface-muted/60"
    >
      <summary className="flex list-none items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-ink-muted hover:text-ink">
        <span>{dict.advancedToggle}</span>
        <ChevronDown
          className="size-4 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>

      <div className="flex flex-col gap-3.5 border-t border-border px-3.5 py-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="nr-acc-hours" className="text-xs font-semibold text-ink">
              {dict.shortHours}
            </label>
            <input
              id="nr-acc-hours"
              type="number"
              step="0.5"
              min="0.5"
              max="24"
              required
              value={shortHours}
              onChange={(e) => onChangeShortHours(e.target.value)}
              className="nr-tabular w-full rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-sm text-ink"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="nr-acc-round" className="text-xs font-semibold text-ink">
              {dict.roundingMode}
            </label>
            <select
              id="nr-acc-round"
              value={rounding}
              onChange={(e) => onChangeRounding(e.target.value as RoundingMode)}
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
            >
              <option value="exact">{dict.roundingExact}</option>
              <option value="floor-hour">{dict.roundingFloor}</option>
              <option value="ceil-hour">{dict.roundingCeil}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="nr-acc-trigger" className="text-xs font-semibold text-ink">
            {dict.triggerMode}
          </label>
          <select
            id="nr-acc-trigger"
            value={triggerMode}
            onChange={(e) =>
              onChangeTriggerMode(e.target.value as WindowTriggerMode)
            }
            className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
          >
            <option value="triggered">{dict.triggerTriggered}</option>
            <option value="fixed">{dict.triggerFixed}</option>
          </select>
        </div>

        <SwitchRow
          title={dict.weeklyToggleTitle}
          description={dict.weeklyToggleHelp}
          checked={weeklyEnabled}
          onChange={onChangeWeeklyEnabled}
          surfaceClassName="bg-surface"
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="nr-acc-url" className="text-xs font-semibold text-ink">
            {dict.launcherUrlLabel}
          </label>
          <input
            id="nr-acc-url"
            type="url"
            value={launcherUrl}
            onChange={(e) => onChangeLauncherUrl(e.target.value)}
            placeholder={dict.launcherUrlPlaceholder}
            aria-invalid={urlError || undefined}
            className={`w-full rounded-lg border bg-canvas px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-muted/70 ${
              urlError ? "border-status-limit" : "border-border"
            }`}
          />
          {urlError ? (
            <span className="text-xs font-semibold text-status-limit">
              {dict.launcherUrlError}
            </span>
          ) : null}
        </div>
      </div>
    </details>
  );
}
