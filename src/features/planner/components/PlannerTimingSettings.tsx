import { ChevronDown, ChevronUp, SlidersHorizontal } from "lucide-react";
import type { AccountConfig } from "@/features/accounts/types";
import { MAX_PLANNER_MINUTES } from "@/features/planner/engine/say-hi";
import type { Dictionary } from "@/lib/i18n";

type Copy = Dictionary["sayHiPlanner"];

interface TimingProps {
  copy: Copy;
  accounts: AccountConfig[];
  timeLeft: string;
  stagger: string;
  independentIds: ReadonlySet<string>;
  targets: ReadonlyMap<string, string>;
  onTimeLeft: (value: string) => void;
  onStagger: (value: string) => void;
  onIndependent: (id: string) => void;
  onTarget: (id: string, value: string) => void;
  onMove: (id: string, neighborId: string) => void;
}

const control = "h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-ink nr-tabular";
const arrow = "grid size-9 cursor-pointer place-items-center rounded-lg border border-border hover:bg-surface-muted disabled:cursor-default disabled:opacity-35";

/** Keeps custom reset targets and same-provider ordering out of the main form. */
export function PlannerTimingSettings({
  copy, accounts, timeLeft, stagger, independentIds, targets,
  onTimeLeft, onStagger, onIndependent, onTarget, onMove,
}: TimingProps) {
  return (
    <details className="group/timing rounded-xl border border-border bg-surface-elevated/55">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <SlidersHorizontal aria-hidden="true" className="size-4 text-ink-muted" />
        {copy.settings}
        <ChevronDown aria-hidden="true" className="ml-auto size-4 text-ink-muted group-open/timing:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-border p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label htmlFor="planner-time-left" className="grid gap-1 text-xs font-medium text-ink-muted">
            {copy.timeLeft}
            <input id="planner-time-left" name="timeLeft" type="number" min={0} max={MAX_PLANNER_MINUTES} value={timeLeft} onChange={(event) => onTimeLeft(event.target.value)} className={control} />
          </label>
          <label htmlFor="planner-stagger" className="grid gap-1 text-xs font-medium text-ink-muted">
            {copy.stagger}
            <input id="planner-stagger" name="stagger" type="number" min={0} max={MAX_PLANNER_MINUTES} value={stagger} onChange={(event) => onStagger(event.target.value)} className={control} />
          </label>
        </div>
        {accounts.length > 0 && <p className="text-xs text-ink-muted">{copy.settingsHint}</p>}
        <ul className="divide-y divide-border">
          {accounts.map((account) => {
            const independent = independentIds.has(account.id);
            const peers = accounts.filter((peer) => peer.provider === account.provider && !independentIds.has(peer.id));
            const position = peers.findIndex((peer) => peer.id === account.id);
            const previous = peers[position - 1];
            const next = peers[position + 1];
            const hasSameProvider = accounts.some((peer) => peer.id !== account.id && peer.provider === account.provider);
            return (
              <li key={account.id} className="grid gap-2 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,11rem)_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{account.label}</p>
                  {hasSameProvider && (
                    <label className="flex min-h-9 w-fit cursor-pointer items-center gap-2 text-xs text-ink-muted">
                      <input type="checkbox" name="independentAccount" value={account.id} checked={independent} onChange={() => onIndependent(account.id)} className="size-4 accent-accent" />
                      {copy.independent}
                      <span className="sr-only"> {account.label}</span>
                    </label>
                  )}
                </div>
                <label htmlFor={`planner-target-${account.id}`} className="grid gap-1 text-xs text-ink-muted">
                  {copy.override}<span className="sr-only"> {account.label}</span>
                  <input id={`planner-target-${account.id}`} name={`target-${account.id}`} type="number" min={0} max={MAX_PLANNER_MINUTES} value={targets.get(account.id) ?? ""} placeholder={copy.useDefault} onChange={(event) => onTarget(account.id, event.target.value)} className={control} />
                </label>
                {peers.length > 1 && !independent && (
                  <div className="flex gap-1">
                    <button type="button" disabled={!previous} onClick={() => previous && onMove(account.id, previous.id)} className={arrow} aria-label={`${copy.moveEarlier} — ${account.label}`}><ChevronUp aria-hidden="true" className="size-4" /></button>
                    <button type="button" disabled={!next} onClick={() => next && onMove(account.id, next.id)} className={arrow} aria-label={`${copy.moveLater} — ${account.label}`}><ChevronDown aria-hidden="true" className="size-4" /></button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
