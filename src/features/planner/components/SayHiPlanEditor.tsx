"use client";

import { useEffect, useRef, useState } from "react";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type { AccountConfig, GlobalResetEvent } from "@/features/accounts/types";
import { PlannerTimingSettings } from "@/features/planner/components/PlannerTimingSettings";
import { SayHiPlanResults } from "@/features/planner/components/SayHiPlanResults";
import { DEFAULT_STAGGER_MINUTES, DEFAULT_TIME_LEFT_MINUTES, planSayHi, type SayHiPlanRow } from "@/features/planner/engine/say-hi";
import { getDictionary, type Locale } from "@/lib/i18n";
import { toDateTimeLocalValue } from "@/lib/time/format";

interface SayHiPlanEditorProps {
  accounts: AccountConfig[];
  globalResets?: GlobalResetEvent[];
  now: Date;
  locale: Locale;
  onCancel: () => void;
  onSave: (workAt: Date, rows: SayHiPlanRow[]) => void;
  onStartAccount?: (account: AccountConfig) => void;
  onDownloadedIcs?: () => void;
}

function toggleId(ids: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
}

function suggestedWorkTime(now: Date): string {
  const work = new Date(now);
  work.setHours(22, 0, 0, 0);
  if (work <= now) work.setDate(work.getDate() + 1);
  return toDateTimeLocalValue(work);
}

function distinguishAccounts(accounts: AccountConfig[]): AccountConfig[] {
  const totals = new Map<string, number>();
  const positions = new Map<string, number>();
  const key = (account: AccountConfig) => `${account.provider}:${account.label}`;
  for (const account of accounts) {
    const group = key(account);
    totals.set(group, (totals.get(group) ?? 0) + 1);
  }
  return accounts.map((account) => {
    const group = key(account);
    if (totals.get(group) === 1) return account;
    const position = (positions.get(group) ?? 0) + 1;
    positions.set(group, position);
    return { ...account, label: `${account.label} (${position})` };
  });
}

/** Keeps an unsaved draft separate from the list and builds its preview from the live clock. */
export function SayHiPlanEditor({
  accounts,
  globalResets,
  now,
  locale,
  onCancel,
  onSave,
  onStartAccount,
  onDownloadedIcs,
}: SayHiPlanEditorProps) {
  const copy = getDictionary(locale).sayHiPlanner;
  const startInput = useRef<HTMLInputElement>(null);
  const [dateInput, setDateInput] = useState(() => suggestedWorkTime(now));
  const [excludedIds, setExcludedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [independentIds, setIndependentIds] = useState<ReadonlySet<string>>(() => new Set());
  const [order, setOrder] = useState<string[]>([]);
  const [timeLeft, setTimeLeft] = useState(String(DEFAULT_TIME_LEFT_MINUTES));
  const [stagger, setStagger] = useState(String(DEFAULT_STAGGER_MINUTES));
  const [targets, setTargets] = useState<ReadonlyMap<string, string>>(() => new Map());

  useEffect(() => {
    startInput.current?.focus();
  }, []);

  const displayAccounts = distinguishAccounts(accounts);
  const byId = new Map(displayAccounts.map((account) => [account.id, account]));
  const ordered = new Set([...order, ...byId.keys()]);
  const included = Array.from(ordered, (id) => byId.get(id)).filter(
    (account): account is AccountConfig => !!account && !excludedIds.has(account.id),
  );
  const parsed = dateInput ? new Date(dateInput) : null;
  const workAt = parsed && Number.isFinite(+parsed) && toDateTimeLocalValue(parsed) === dateInput ? parsed : null;
  const message = !workAt ? copy.pickTime : workAt < now ? copy.pastTime
    : included.length === 0 ? copy.pickAccounts : null;
  const rows = !message && workAt ? planSayHi({
    accounts: included, globalResets, now, workAt,
    timeLeftMinutes: timeLeft === "" ? DEFAULT_TIME_LEFT_MINUTES : Number(timeLeft),
    staggerMinutes: stagger === "" ? DEFAULT_STAGGER_MINUTES : Number(stagger),
    independentIds,
    accountTargets: new Map(Array.from(targets, ([id, value]) => [id, Number(value)])),
  }) : [];

  function moveAccount(id: string, neighborId: string) {
    setOrder([...ordered].filter((accountId) => byId.has(accountId)).map((accountId) => {
      if (accountId === id) return neighborId;
      if (accountId === neighborId) return id;
      return accountId;
    }));
  }

  return (
    <form id="say-hi-plan-editor" aria-labelledby="say-hi-plan-editor-heading" noValidate
      className="border-y border-border bg-surface-elevated/40 px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (workAt && !message && rows.length) onSave(workAt, rows);
      }}>
      <h3 id="say-hi-plan-editor-heading" className="mb-3 text-sm font-semibold">{copy.newPlan}</h3>
      <div className="grid min-w-0 gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-6">
        <div className="min-w-0 space-y-4">
          <div className="grid min-w-0 gap-1.5">
            <label htmlFor="planner-work-at" className="text-sm font-semibold">{copy.workAt}</label>
            <input
              ref={startInput}
              id="planner-work-at"
              name="workAt"
              type="datetime-local"
              required
              value={dateInput}
              onChange={(event) => setDateInput(event.target.value)}
              aria-describedby="planner-work-hint"
              className="nr-tabular min-h-11 w-full min-w-0 max-w-full rounded-lg border border-border-strong bg-surface-elevated px-2 text-sm text-ink"
            />
            <p id="planner-work-hint" className="text-xs text-ink-muted">{copy.workHint}</p>
          </div>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-semibold">{copy.accounts}</legend>
            <div className="flex flex-wrap gap-2">
              {displayAccounts.map((account) => (
                <label key={account.id} className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface-elevated/60 px-2.5 py-1 text-xs has-[:checked]:border-accent/50 has-[:checked]:bg-accent/5">
                  <input type="checkbox" name="account" value={account.id} checked={!excludedIds.has(account.id)} onChange={() => setExcludedIds((previous) => toggleId(previous, account.id))} className="size-4 shrink-0 accent-accent" />
                  <span className="min-w-0 break-words font-medium">{account.label}<span className="block text-ink-muted">{PROVIDER_PRESETS[account.provider].displayName}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <PlannerTimingSettings
            copy={copy} accounts={included} timeLeft={timeLeft} stagger={stagger}
            independentIds={independentIds} targets={targets}
            onTimeLeft={setTimeLeft} onStagger={setStagger} onMove={moveAccount}
            onIndependent={(id) => setIndependentIds((previous) => toggleId(previous, id))}
            onTarget={(id, value) => setTargets((previous) => {
              const next = new Map(previous);
              if (value === "") next.delete(id);
              else next.set(id, value);
              return next;
            })}
          />
        </div>
        {message ? <p role="status" className="self-start rounded-xl border border-border p-3 text-sm text-ink-muted">{message}</p>
          : workAt && (
            <SayHiPlanResults
              rows={rows}
              now={now}
              workAt={workAt}
              locale={locale}
              accounts={accounts}
              globalResets={globalResets}
              onStartAccount={onStartAccount}
              onDownloadedIcs={onDownloadedIcs}
            />
          )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto text-xs text-ink-muted">{copy.planExpires}</p>
        <button type="button" onClick={onCancel} className="min-h-10 cursor-pointer rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted">
          {copy.cancelPlan}
        </button>
        <button type="submit" disabled={rows.length === 0} className="min-h-10 cursor-pointer rounded-lg bg-accent px-3 text-sm font-semibold text-accent-ink hover:bg-accent/85 disabled:cursor-default disabled:opacity-50">
          {copy.savePlan}
        </button>
      </div>
    </form>
  );
}
