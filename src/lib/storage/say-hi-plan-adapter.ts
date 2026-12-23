import type { ProviderId } from "@/features/accounts/types";
import type { SayHiPlanRow } from "@/features/planner/engine/say-hi";

const KEY_PREFIX = "yournextreset:say-hi:v1:";

export interface SavedSayHiPlan {
  id: string;
  workAt: Date;
  savedAt: Date;
  rows: SayHiPlanRow[];
}

interface PlannerStorageAdapter {
  load(): SavedSayHiPlan[] | null;
  pruneExpired(now: Date): SavedSayHiPlan[] | null;
  save(plan: SavedSayHiPlan): boolean;
  remove(id: string): boolean;
  ownsKey(key: string | null): boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function oneOf<T extends string>(value: unknown, choices: readonly T[]): value is T {
  return choices.some((choice) => value === choice);
}

function dateFrom(value: unknown): Date | null {
  if (typeof value !== "string" || value.length > 27) return null;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString() === value ? date : null;
}

function decodeRow(value: unknown): SayHiPlanRow | null {
  if (!isRecord(value) || !isRecord(value.account)) return null;
  const { account, kind, block, adjustment, quotaPct, staggerMissed } = value;
  const { id, label, provider } = account;
  const targetResetAt = dateFrom(value.targetResetAt);
  const pingAt = dateFrom(value.pingAt);
  const resetAt = dateFrom(value.resetAt);
  const unlockAt = dateFrom(value.unlockAt);
  const isProvider = oneOf<ProviderId>(provider, ["claude", "chatgpt", "antigravity"]);
  const isKind = oneOf<SayHiPlanRow["kind"]>(kind, ["say-hi", "say-hi-now", "active", "fixed", "blocked"]);
  if (typeof id !== "string" || !id || typeof label !== "string" || !label || !isProvider || !isKind || !targetResetAt) return null;
  if ((value.pingAt !== null && !pingAt) || (value.resetAt !== null && !resetAt) || (value.unlockAt !== null && !unlockAt)) return null;
  if ((kind === "say-hi" || kind === "say-hi-now") && (!pingAt || !resetAt)) return null;

  return {
    account: { id, label, provider }, kind, pingAt, resetAt, unlockAt, targetResetAt,
    block: oneOf(block, ["short", "weekly", "both"]) ? block : undefined,
    adjustment: oneOf(adjustment, ["timing", "rounding", "scheduled"]) ? adjustment : undefined,
    quotaPct: typeof quotaPct === "number" && quotaPct >= 0 && quotaPct <= 100 ? quotaPct : undefined,
    staggerMissed: staggerMissed === true,
  };
}

function decodePlan(id: string, raw: string): SavedSayHiPlan | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.id !== id || !Array.isArray(parsed.rows) || !parsed.rows.length) return null;
    const savedAt = dateFrom(parsed.savedAt);
    const workAt = dateFrom(parsed.workAt);
    const rows = parsed.rows.map(decodeRow);
    if (!workAt || !savedAt || rows.some((row) => !row)) return null;
    return { id, workAt, savedAt, rows: rows.filter((row): row is SayHiPlanRow => row !== null) };
  } catch {
    return null;
  }
}

function openStorage(): Storage {
  return window.localStorage;
}

/** Stores immutable previews per key so tabs can save different plans without overwriting each other. */
export class LocalSayHiPlanAdapter implements PlannerStorageAdapter {
  constructor(private readonly getStorage = openStorage) {}

  ownsKey(key: string | null): boolean {
    return key === null || key.startsWith(KEY_PREFIX);
  }

  load(): SavedSayHiPlan[] | null {
    try {
      const storage = this.getStorage();
      const plans: SavedSayHiPlan[] = [];
      for (const key of Object.keys(storage)) {
        if (!key.startsWith(KEY_PREFIX)) continue;
        const raw = storage.getItem(key);
        const plan = raw && decodePlan(key.slice(KEY_PREFIX.length), raw);
        if (plan) plans.push(plan);
      }
      return plans.sort((a, b) => +b.savedAt - +a.savedAt);
    } catch {
      return null;
    }
  }

  /** Deletes plans at their saved work start, independent of the suggested Say Hi times. */
  pruneExpired(now: Date): SavedSayHiPlan[] | null {
    const plans = this.load();
    if (!plans || !Number.isFinite(+now)) return plans;
    return plans.filter((plan) => {
      if (plan.workAt > now) return true;
      this.remove(plan.id);
      return false;
    });
  }

  save(plan: SavedSayHiPlan): boolean {
    try {
      const storage = this.getStorage();
      const key = KEY_PREFIX + plan.id;
      if (storage.getItem(key) !== null) return false;
      // Copy only planner display fields; tracker state and launcher links stay in their own store.
      const rows = plan.rows.map((row) => {
        const { id, label, provider } = row.account;
        return { ...row, account: { id, label, provider } };
      });
      storage.setItem(key, JSON.stringify({ ...plan, rows }));
      return true;
    } catch {
      return false;
    }
  }

  remove(id: string): boolean {
    try {
      this.getStorage().removeItem(KEY_PREFIX + id);
      return true;
    } catch {
      return false;
    }
  }
}
