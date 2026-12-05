"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Laptop,
  Link2,
  Loader2,
  QrCode,
  Smartphone,
} from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { SyncStatus } from "@/lib/sync/types";

interface SyncSetupPanelProps {
  locale: Locale;
  status: SyncStatus;
  busy: boolean;
  onEnable: () => void;
  onJoinSubmit: (rawInput: string) => void;
}

/**
 * Playful, low-friction setup flow with two direct tactile choice cards
 * ("Start here" vs "Join a room") and a clean focused Join form.
 */
export function SyncSetupPanel({
  locale,
  status,
  busy,
  onEnable,
  onJoinSubmit,
}: SyncSetupPanelProps) {
  const dict = getDictionary(locale).sync;
  const [mode, setMode] = useState<"choose" | "join">("choose");
  const [joinInput, setJoinInput] = useState("");
  const isConnecting = busy || status === "connecting";

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!joinInput.trim()) return;
    onJoinSubmit(joinInput);
  };

  if (mode === "join") {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <button
          type="button"
          onClick={() => setMode("choose")}
          className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-md py-0.5 text-xs font-semibold text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>{dict.backButton}</span>
        </button>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="nr-sync-join-input"
            className="font-display text-base font-bold tracking-tight text-ink"
          >
            {dict.joinSectionTitle}
          </label>
          <p className="text-xs leading-relaxed text-ink-muted">
            {dict.joinDeviceHelper}
          </p>
        </div>

        <div className="relative">
          <Link2
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id="nr-sync-join-input"
            type="text"
            autoFocus
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            placeholder={dict.joinPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="h-11 w-full rounded-lg border border-border bg-surface-elevated pr-3.5 pl-10 font-mono text-xs text-ink placeholder:font-sans placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={isConnecting || !joinInput.trim()}
          className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink transition-all hover:opacity-90 disabled:opacity-50 motion-safe:active:scale-[0.98]"
        >
          {isConnecting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          <span>{isConnecting ? dict.joiningButton : dict.joinButton}</span>
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Tactile tilted device tiles — lightweight personality without clutter */}
      <div className="flex flex-col items-center gap-2.5 pt-1 text-center">
        <div className="flex items-center gap-2.5" aria-hidden="true">
          <span className="grid size-11 -rotate-6 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent shadow-xs transition-transform motion-safe:hover:rotate-0">
            <Laptop className="size-5" />
          </span>
          <ArrowLeftRight className="size-4 text-ink-muted" />
          <span className="grid size-11 rotate-6 place-items-center rounded-xl border border-border-strong bg-surface-elevated text-ink shadow-xs transition-transform motion-safe:hover:rotate-0">
            <Smartphone className="size-5" />
          </span>
        </div>

        <div className="space-y-1">
          <p className="font-display text-base font-bold tracking-tight text-ink">
            {dict.setupHeadline}
          </p>
          <p className="mx-auto max-w-xs text-xs leading-relaxed text-ink-muted">
            {dict.setupSubtitle}
          </p>
        </div>
      </div>

      {/* Two equal tactile choice cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          disabled={isConnecting}
          onClick={onEnable}
          className="group flex cursor-pointer flex-col items-start gap-3 rounded-xl border border-accent/35 bg-accent/[0.06] p-4 text-left transition-all hover:border-accent hover:bg-accent/[0.11] disabled:opacity-60 motion-safe:active:scale-[0.98]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-ink">
              {isConnecting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <QrCode className="size-4" aria-hidden="true" />
              )}
            </span>
            <ArrowRight
              className="size-4 text-accent transition-transform motion-safe:group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-0.5">
            <span className="block text-sm font-bold text-ink">
              {isConnecting ? dict.enablingButton : dict.choiceNewTitle}
            </span>
            <span className="block text-xs leading-snug text-ink-muted">
              {dict.choiceNewBody}
            </span>
          </div>
        </button>

        <button
          type="button"
          disabled={isConnecting}
          onClick={() => setMode("join")}
          className="group flex cursor-pointer flex-col items-start gap-3 rounded-xl border border-border bg-surface-elevated p-4 text-left transition-all hover:border-border-strong hover:bg-surface-muted/70 disabled:opacity-60 motion-safe:active:scale-[0.98]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="grid size-9 place-items-center rounded-lg border border-border bg-surface text-ink">
              <Link2 className="size-4" aria-hidden="true" />
            </span>
            <ArrowRight
              className="size-4 text-ink-muted transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:text-ink"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-0.5">
            <span className="block text-sm font-bold text-ink">
              {dict.choiceJoinTitle}
            </span>
            <span className="block text-xs leading-snug text-ink-muted">
              {dict.choiceJoinBody}
            </span>
          </div>
        </button>
      </div>
    </div>
  );
}
