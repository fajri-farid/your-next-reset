"use client";

import { CalendarClock, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  AccountConfig,
  GlobalResetEvent,
  SavedSayHiPlanRecord,
} from "@/features/accounts/types";
import { SayHiPlanEditor } from "@/features/planner/components/SayHiPlanEditor";
import { SayHiPlanResults } from "@/features/planner/components/SayHiPlanResults";
import type { SayHiPlanRow } from "@/features/planner/engine/say-hi";
import {
  deserializeSayHiPlan,
  resolveDisplayAccountLabels,
} from "@/features/planner/engine/saved-plans";
import { useMinuteClock } from "@/features/planner/hooks/use-minute-clock";
import { formatPlanDateTime } from "@/features/planner/utils/planner-clock";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { SavedSayHiPlan } from "@/lib/storage/say-hi-plan-adapter";

interface SavePlanOutcome {
  saved: SavedSayHiPlanRecord | null;
  limitReached: boolean;
  storageError: boolean;
}

/**
 * Isolated Say Hi Planner section driven by a minute-aligned clock instead of the
 * tracker board's 1-second timer tick. Reads and writes plans via `AppStateV1` so
 * schedules automatically flow through Live Sync, offline backups, Pocket, and alerts.
 */
export function SayHiPlanner({
  accounts,
  globalResets,
  savedPlans,
  fallbackNow,
  locale,
  onSavePlan,
  onDeletePlan,
  onPruneExpiredPlans,
  onStartAccount,
  onDownloadedIcs,
}: {
  accounts: AccountConfig[];
  globalResets?: GlobalResetEvent[];
  savedPlans?: readonly SavedSayHiPlanRecord[];
  fallbackNow: string;
  locale: Locale;
  onSavePlan: (plan: SavedSayHiPlan) => SavePlanOutcome;
  onDeletePlan: (planId: string) => boolean;
  onPruneExpiredPlans: () => boolean;
  onStartAccount: (account: AccountConfig) => void;
  onDownloadedIcs: () => void;
}) {
  const copy = getDictionary(locale).sayHiPlanner;
  const { pushToast } = useToast();
  const addButton = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SavedSayHiPlan | null>(null);

  const plans = (savedPlans ?? []).map(deserializeSayHiPlan);
  const displayLabels = resolveDisplayAccountLabels(accounts);
  const hasSavedPlans = plans.length > 0;
  const { now, refreshNow } = useMinuteClock(
    editing || hasSavedPlans,
    fallbackNow,
    fallbackNow,
  );
  const visiblePlans = plans.filter((plan) => plan.workAt > now);
  const nextExpiry = plans.reduce(
    (earliest, plan) => Math.min(earliest, +plan.workAt),
    Infinity,
  );

  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    let timer: number | undefined;
    function pruneIfDue() {
      const checkedAt = new Date();
      if (checkedAt.getTime() < nextExpiry) return;
      onPruneExpiredPlans();
      setPendingDelete((plan) => (plan && plan.workAt > checkedAt ? plan : null));
    }
    function schedule() {
      window.clearTimeout(timer);
      const remaining = nextExpiry - Date.now();
      if (remaining <= 0) {
        if (!document.hidden) pruneIfDue();
      } else {
        // Browser timeouts use a signed 32-bit delay. Recheck long plans without overflowing.
        timer = window.setTimeout(schedule, Math.min(remaining, 2_147_483_647));
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === "visible") schedule();
    };
    timer = window.setTimeout(schedule, 0);
    window.addEventListener("pageshow", schedule);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", schedule);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [nextExpiry, onPruneExpiredPlans]);

  function openEditor() {
    refreshNow();
    setEditing(true);
  }

  function closeEditor() {
    setEditing(false);
    requestAnimationFrame(() => addButton.current?.focus());
  }

  function save(workAt: Date, rows: SayHiPlanRow[]) {
    const savedAt = refreshNow();
    if (workAt <= savedAt) return;
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16).padStart(8, "0")).join("");
    const outcome = onSavePlan({ id, workAt, savedAt, rows });
    if (outcome.limitReached) {
      pushToast({ variant: "limit", title: copy.planLimitReached });
      return;
    }
    if (outcome.storageError || !outcome.saved) {
      pushToast({ variant: "soon", title: copy.planStorageError });
      return;
    }
    pushToast({ variant: "ready", title: copy.planSaved });
    closeEditor();
  }

  function remove() {
    if (!pendingDelete) return;
    const deleted = onDeletePlan(pendingDelete.id);
    pushToast({ variant: deleted ? "info" : "soon", title: deleted ? copy.planRemoved : copy.planStorageError });
    setPendingDelete(null);
  }

  if (accounts.length === 0 && visiblePlans.length === 0) return null;

  return (
    <section aria-labelledby="say-hi-planner-heading" className="nr-card min-w-0 border-l-2 border-l-accent">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
        <h2 id="say-hi-planner-heading" className="flex min-w-0 items-center gap-2.5 text-sm font-semibold sm:text-base">
          <span className="hidden size-9 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent sm:grid">
            <CalendarClock aria-hidden="true" className="size-5" />
          </span>
          {copy.title}
        </h2>
        {!editing && accounts.length > 0 && (
          <button ref={addButton} type="button" onClick={openEditor}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-ink hover:bg-accent/85">
            <Plus aria-hidden="true" className="size-4" />{copy.addPlan}
          </button>
        )}
      </div>
      {editing && accounts.length > 0 && (
        <SayHiPlanEditor
          accounts={accounts}
          globalResets={globalResets}
          now={now}
          locale={locale}
          onCancel={closeEditor}
          onSave={save}
          onStartAccount={onStartAccount}
          onDownloadedIcs={onDownloadedIcs}
        />
      )}
      {visiblePlans.length === 0 && !editing && (
        <p className="px-4 pb-3 text-sm text-ink-muted">{copy.noSavedPlans}</p>
      )}
      {visiblePlans.length > 0 && (
        <ul aria-label={copy.savedPlans} className="grid gap-2 px-4 pb-4 pt-1">
          {visiblePlans.map((plan) => (
            <li key={plan.id} className="min-w-0">
              <details className="group/saved rounded-xl border border-border bg-surface-elevated/50">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3 py-2 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <time dateTime={plan.workAt.toISOString()} className="nr-tabular block text-sm font-semibold">{formatPlanDateTime(plan.workAt, locale)}</time>
                    <span className="block break-words text-xs text-ink-muted">
                      {plan.rows
                        .map(({ account }) => displayLabels.get(account.id) ?? account.label)
                        .join(", ")}
                    </span>
                  </span>
                  <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-ink-muted group-open/saved:rotate-180" />
                </summary>
                <div className="grid gap-2 border-t border-border p-3">
                  <p className="text-xs text-ink-muted">{copy.savedSnapshot}</p>
                  <SayHiPlanResults
                    rows={plan.rows}
                    workAt={plan.workAt}
                    now={now}
                    locale={locale}
                    saved
                    accounts={accounts}
                    globalResets={globalResets}
                    onStartAccount={onStartAccount}
                    onDownloadedIcs={onDownloadedIcs}
                  />
                  <button type="button" onClick={() => setPendingDelete(plan)} className="flex min-h-10 w-fit cursor-pointer items-center gap-2 rounded-lg px-2 text-xs font-medium text-status-limit hover:bg-status-limit/10">
                    <Trash2 aria-hidden="true" className="size-4" />{copy.deletePlan}
                  </button>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {pendingDelete && (
        <Dialog open onClose={() => setPendingDelete(null)} title={copy.deletePlan} closeLabel={copy.closePlanDialog}>
          <div className="grid gap-4 p-4">
            <p className="text-sm text-ink-muted">{copy.confirmPlanDelete} <strong>{formatPlanDateTime(pendingDelete.workAt, locale)}</strong>?</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setPendingDelete(null)} className="min-h-10 cursor-pointer rounded-lg border border-border px-3 text-sm hover:bg-surface-elevated">{copy.cancelPlanDelete}</button>
              <button type="button" onClick={remove} className="min-h-10 cursor-pointer rounded-lg border border-status-limit bg-status-limit/10 px-3 text-sm font-semibold text-status-limit hover:bg-status-limit/15">{copy.deletePlan}</button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}
