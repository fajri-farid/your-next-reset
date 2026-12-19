"use client";

import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Route-segment error boundary fallback that keeps users oriented and lets them
 * retry rendering or return home without exposing raw internal error traces.
 */
export default function RouteError({ reset }: RouteErrorProps) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <div className="nr-card flex w-full flex-col items-center gap-4 p-6 sm:p-8">
        <span className="inline-flex size-11 items-center justify-center rounded-xl border border-status-limit/35 bg-status-limit/12 text-status-limit">
          <AlertTriangle className="size-5" aria-hidden="true" />
        </span>

        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Something went wrong
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted">
            This view ran into an unexpected hiccup. Your saved timers stay safe
            on this device.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>Try again</span>
          </button>

          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted"
          >
            <Home className="size-4" aria-hidden="true" />
            <span>Back to tracker</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
