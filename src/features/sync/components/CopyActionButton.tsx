"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Copy } from "lucide-react";

interface CopyActionButtonProps {
  textToCopy: string;
  label: string;
  copiedLabel: string;
  failedLabel: string;
  variant?: "primary" | "secondary";
  fullWidth?: boolean;
}

function fallbackLegacyCopy(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

/**
 * Accessible clipboard copy button with tactile press feedback, icon & tone swap,
 * external `role="status"` live region, non-blocking repeat clicks, and safe fallback.
 */
export function CopyActionButton({
  textToCopy,
  label,
  copiedLabel,
  failedLabel,
  variant = "primary",
  fullWidth = false,
}: CopyActionButtonProps) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "failed">("idle");
  const [liveMessage, setLiveMessage] = useState("");
  const timerRef = useRef<number | null>(null);
  const lastAnnouncementRef = useRef("");

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const announce = useCallback((baseMessage: string) => {
    const nextMessage =
      baseMessage === lastAnnouncementRef.current
        ? `${baseMessage}\u00A0`
        : baseMessage;
    lastAnnouncementRef.current = nextMessage;
    setLiveMessage(nextMessage);
  }, []);

  const handleCopy = useCallback(async () => {
    if (!textToCopy) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    let ok = false;
    try {
      await navigator.clipboard.writeText(textToCopy);
      ok = true;
    } catch {
      ok = fallbackLegacyCopy(textToCopy);
    }

    setFeedback(ok ? "copied" : "failed");
    announce(ok ? copiedLabel : failedLabel);

    timerRef.current = window.setTimeout(() => {
      setFeedback("idle");
      setLiveMessage("");
    }, 2200);
  }, [announce, copiedLabel, failedLabel, textToCopy]);

  const styleClass =
    feedback === "copied"
      ? "border border-status-ready/45 bg-status-ready/15 text-status-ready"
      : feedback === "failed"
        ? "border border-status-limit/45 bg-status-limit/15 text-status-limit"
        : variant === "primary"
          ? "bg-accent text-accent-ink hover:opacity-90"
          : "border border-border bg-surface-elevated text-ink hover:border-border-strong hover:bg-surface-muted";

  return (
    <span className={fullWidth ? "block w-full" : "inline-flex items-center"}>
      <button
        type="button"
        onClick={() => void handleCopy()}
        data-copied={feedback === "copied" ? "" : undefined}
        data-failed={feedback === "failed" ? "" : undefined}
        className={`inline-flex h-10 min-w-9 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-all motion-safe:active:scale-[0.98] ${
          fullWidth ? "w-full" : ""
        } ${styleClass}`}
      >
        {feedback === "copied" ? (
          <Check className="size-3.5 shrink-0" aria-hidden="true" />
        ) : feedback === "failed" ? (
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>
          {feedback === "copied"
            ? copiedLabel
            : feedback === "failed"
              ? failedLabel
              : label}
        </span>
      </button>
      <span role="status" className="sr-only">
        {liveMessage}
      </span>
    </span>
  );
}
