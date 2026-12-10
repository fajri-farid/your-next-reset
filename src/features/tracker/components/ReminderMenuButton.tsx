"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarPlus, Download, ExternalLink } from "lucide-react";
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildIcsFilename,
} from "@/features/tracker/engine/calendar-reminder";
import { getDictionary, type Locale } from "@/lib/i18n";

interface ReminderMenuButtonProps {
  accountLabel: string;
  eventTitle: string;
  startAt: Date;
  uidSeed: string;
  locale: Locale;
  compact?: boolean;
  onDownloadedIcs?: () => void;
}

/**
 * Spatially anchored calendar reminder popover offering 1-click Google Calendar
 * links and RFC 5545 `.ics` downloads for offline-proof phone & desktop alarms.
 */
export function ReminderMenuButton({
  accountLabel,
  eventTitle,
  startAt,
  uidSeed,
  locale,
  compact = false,
  onDownloadedIcs,
}: ReminderMenuButtonProps) {
  const dict = getDictionary(locale).reminders;
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const reminderInput = {
    title: eventTitle,
    description: dict.eventDescription,
    startAt,
    durationMinutes: 15,
    uidSeed,
  };

  const googleUrl = buildGoogleCalendarUrl(reminderInput);

  const handleDownloadIcs = () => {
    const content = buildIcsContent(reminderInput);
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = buildIcsFilename(accountLabel);
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
    setOpen(false);
    onDownloadedIcs?.();
  };

  return (
    <div
      ref={wrapRef}
      className="relative inline-flex"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={compact ? `${dict.buttonLabel} ${accountLabel}` : undefined}
        title={dict.buttonLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={
          compact
            ? `grid min-h-7 min-w-7 cursor-pointer place-items-center rounded-lg transition-colors ${
                open
                  ? "bg-accent/15 text-accent"
                  : "text-ink-muted hover:bg-surface-muted hover:text-ink"
              }`
            : `inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                open
                  ? "border-accent bg-accent/15 text-accent"
                  : "border-border bg-surface-elevated text-ink hover:border-accent/60 hover:text-accent"
              }`
        }
      >
        <CalendarPlus className="size-3.5 shrink-0" aria-hidden="true" />
        {compact ? null : <span>{dict.buttonLabel}</span>}
      </button>

      {open ? (
        <div
          id={menuId}
          className="nr-card absolute right-0 top-full z-40 mt-2 flex w-52 max-w-[calc(100vw-2rem)] flex-col gap-1 p-1.5 shadow-xl"
        >
          <a
            href={googleUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
          >
            <span>{dict.googleCalendar}</span>
            <ExternalLink
              className="size-3.5 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
          </a>
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
          >
            <span>{dict.downloadIcs}</span>
            <Download
              className="size-3.5 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
          </button>
        </div>
      ) : null}
    </div>
  );
}
