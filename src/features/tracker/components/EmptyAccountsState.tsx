"use client";

import { Clock, Plus, Sparkles } from "lucide-react";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type { ProviderId } from "@/features/accounts/types";
import type { Dictionary } from "@/lib/i18n";

interface EmptyAccountsStateProps {
  dict: Dictionary["accountsSection"];
  demoDict?: Dictionary["demo"];
  onQuickAdd: (provider: ProviderId) => void;
  onTryDemo?: () => void;
}

const QUICK_PROVIDERS: ProviderId[] = ["claude", "chatgpt", "antigravity"];

/**
 * First-run onboarding card offering 1-click preset creation and an optional
 * in-memory interactive demo sandbox with zero login friction.
 */
export function EmptyAccountsState({
  dict,
  demoDict,
  onQuickAdd,
  onTryDemo,
}: EmptyAccountsStateProps) {
  return (
    <section className="nr-card flex flex-col items-center gap-4 px-6 py-12 text-center">
      <div className="grid size-12 place-items-center rounded-xl bg-accent/15 text-accent">
        <Clock className="size-6" aria-hidden="true" />
      </div>
      <div className="max-w-md">
        <h2 className="font-display text-2xl font-bold tracking-tight text-ink">
          {dict.emptyTitle}
        </h2>
        <p className="mt-2 text-sm text-ink-muted">{dict.emptyBody}</p>
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
        {QUICK_PROVIDERS.map((provider) => {
          const preset = PROVIDER_PRESETS[provider];
          return (
            <button
              key={provider}
              type="button"
              onClick={() => onQuickAdd(provider)}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-4 py-2 text-xs font-semibold text-ink transition-colors hover:border-accent/60 hover:bg-surface-muted"
            >
              <Plus className="size-3.5 text-accent" aria-hidden="true" />
              {dict.addPrefix} {preset.displayName} (5h)
            </button>
          );
        })}
      </div>

      {onTryDemo && demoDict ? (
        <div className="mt-2 flex flex-col items-center gap-1.5 border-t border-border/70 pt-4">
          <button
            type="button"
            onClick={onTryDemo}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{demoDict.tryButton}</span>
          </button>
          <p className="max-w-xs text-xs text-ink-muted">{demoDict.tryHint}</p>
        </div>
      ) : null}
    </section>
  );
}
