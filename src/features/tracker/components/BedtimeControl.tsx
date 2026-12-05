"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Info, Moon, X } from "lucide-react";

interface BedtimeControlProps {
  sleepTime: string;
  label: string;
  infoTitle: string;
  infoBody: string;
  closeLabel: string;
  onChangeSleepTime: (sleepTime: string) => void;
}

/**
 * Bedtime cutoff input paired with an anchored info popover directly beneath the `i` button.
 * Aligns left on narrow mobile widths (when wrapped) and right on `sm+` viewports to avoid clipping.
 */
export function BedtimeControl({
  sleepTime,
  label,
  infoTitle,
  infoBody,
  closeLabel,
  onChangeSleepTime,
}: BedtimeControlProps) {
  const infoId = useId();
  const [infoOpen, setInfoOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!infoOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setInfoOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInfoOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [infoOpen]);

  return (
    <div ref={wrapRef} className="relative flex items-center gap-1.5">
      <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-muted">
        <Moon className="size-3.5 shrink-0 text-secondary" aria-hidden="true" />
        <span>{label}</span>
        <input
          type="time"
          value={sleepTime}
          onChange={(e) => {
            if (e.target.value) onChangeSleepTime(e.target.value);
          }}
          className="nr-tabular rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-xs text-ink"
        />
      </label>

      <button
        type="button"
        aria-expanded={infoOpen}
        aria-controls={infoId}
        aria-label={infoTitle}
        title={infoTitle}
        onClick={() => setInfoOpen((prev) => !prev)}
        className={`grid size-8 shrink-0 place-items-center rounded-lg border transition-colors ${
          infoOpen
            ? "border-accent bg-accent/15 text-accent"
            : "border-border bg-surface text-ink-muted hover:border-accent/60 hover:text-ink"
        }`}
      >
        <Info className="size-4" aria-hidden="true" />
      </button>

      {infoOpen ? (
        <div
          id={infoId}
          role="region"
          aria-label={infoTitle}
          className="nr-card absolute left-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] p-3.5 shadow-xl sm:left-auto sm:right-0"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-sm font-bold text-ink">
              {infoTitle}
            </p>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              aria-label={closeLabel}
              className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            {infoBody}
          </p>
        </div>
      ) : null}
    </div>
  );
}
