"use client";

import { SwitchRow } from "@/components/ui/SwitchRow";
import type { Dictionary } from "@/lib/i18n";

interface ShortWindowFieldsProps {
  dict: Dictionary["quickModal"];
  offsetMinutes: number | null;
  manualStartTime: string;
  hasPasteText: boolean;
  effectiveHitLimit: boolean;
  onSelectOffset: (minutesAgo: number) => void;
  onChangeManualStart: (value: string) => void;
  onChangeHitLimit: (checked: boolean) => void;
}

const OFFSET_PRESETS = [
  { id: "0", minutesAgo: 0, key: "justNow" as const },
  { id: "15", minutesAgo: 15, key: "ago15m" as const },
  { id: "30", minutesAgo: 30, key: "ago30m" as const },
  { id: "60", minutesAgo: 60, key: "ago1h" as const },
];

/**
 * Short-window input controls inside QuickInputDialog: quick offset presets,
 * exact start time picker, and Hit Limit toggle.
 */
export function ShortWindowFields({
  dict,
  offsetMinutes,
  manualStartTime,
  hasPasteText,
  effectiveHitLimit,
  onSelectOffset,
  onChangeManualStart,
  onChangeHitLimit,
}: ShortWindowFieldsProps) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink">{dict.offsetLabel}</span>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {OFFSET_PRESETS.map((item) => {
            const selected =
              !hasPasteText && !manualStartTime && offsetMinutes === item.minutesAgo;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectOffset(item.minutesAgo)}
                className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  selected
                    ? "border-accent bg-accent/15 text-ink"
                    : "border-border bg-surface-muted text-ink-muted hover:text-ink"
                }`}
              >
                {dict[item.key]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="nr-manual-start" className="text-xs font-semibold text-ink">
          {dict.exactStartLabel}
        </label>
        <input
          id="nr-manual-start"
          type="time"
          value={manualStartTime}
          onChange={(e) => onChangeManualStart(e.target.value)}
          className="nr-tabular w-full rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-sm text-ink"
        />
      </div>

      <SwitchRow
        title={dict.hitLimitSwitchTitle}
        description={dict.hitLimitSwitchHelp}
        checked={effectiveHitLimit}
        onChange={onChangeHitLimit}
      />
    </>
  );
}
