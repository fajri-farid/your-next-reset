import Link from "next/link";
import { Compass, Home, Smartphone } from "lucide-react";

/**
 * Branded 404 screen for unknown routes with direct navigation back to
 * the main tracker and Pocket companion view.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <div className="nr-card flex w-full flex-col items-center gap-4 p-6 sm:p-8">
        <span className="inline-flex size-11 items-center justify-center rounded-xl border border-accent/35 bg-accent/12 text-accent">
          <Compass className="size-5" aria-hidden="true" />
        </span>

        <div className="flex flex-col gap-1.5">
          <p className="font-mono text-xs font-semibold tracking-wider text-ink-muted uppercase">
            404
          </p>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Page not found
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            That link doesn&apos;t match a YourNextReset screen. Head back to
            your timers or open Pocket mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <Home className="size-4" aria-hidden="true" />
            <span>Back to tracker</span>
          </Link>

          <Link
            href="/pocket"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted"
          >
            <Smartphone className="size-4" aria-hidden="true" />
            <span>Open Pocket</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
