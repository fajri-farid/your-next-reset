import type {
  AppStateV1,
  SavedSayHiPlanRecord,
} from "@/features/accounts/types";
import {
  MAX_SAVED_SAY_HI_PLANS,
  pruneExpiredSayHiPlanRecords,
  serializeSayHiPlan,
} from "@/features/planner/engine/saved-plans";
import type { SavedSayHiPlan } from "@/lib/storage/say-hi-plan-adapter";

function withPlans(
  state: AppStateV1,
  plans: SavedSayHiPlanRecord[],
): AppStateV1 {
  const next: AppStateV1 = { ...state };
  if (plans.length > 0) {
    next.sayHiPlans = plans;
  } else {
    delete next.sayHiPlans;
  }
  return next;
}

/**
 * Adds a newly saved Say Hi plan into `AppStateV1` after pruning expired entries.
 * Returns `limitReached: true` when `MAX_SAVED_SAY_HI_PLANS` active plans already exist.
 */
export function saveSayHiPlanState(
  state: AppStateV1,
  plan: SavedSayHiPlan,
  now: Date = new Date(),
): { next: AppStateV1; saved: SavedSayHiPlanRecord | null; limitReached: boolean } {
  if (plan.workAt.getTime() <= now.getTime() || plan.rows.length === 0) {
    return { next: state, saved: null, limitReached: false };
  }

  const active = pruneExpiredSayHiPlanRecords(state.sayHiPlans, now);
  if (active.some((existing) => existing.id === plan.id)) {
    return { next: state, saved: null, limitReached: false };
  }
  if (active.length >= MAX_SAVED_SAY_HI_PLANS) {
    return { next: withPlans(state, active), saved: null, limitReached: true };
  }

  const record = serializeSayHiPlan(plan);
  const nextPlans = [record, ...active].sort(
    (a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt),
  );
  return {
    next: withPlans(state, nextPlans),
    saved: record,
    limitReached: false,
  };
}

/** Removes a saved Say Hi plan by ID while pruning any expired plans. */
export function deleteSayHiPlanState(
  state: AppStateV1,
  planId: string,
  now: Date = new Date(),
): AppStateV1 {
  const remaining = pruneExpiredSayHiPlanRecords(state.sayHiPlans, now).filter(
    (plan) => plan.id !== planId,
  );
  return withPlans(state, remaining);
}

/** Prunes expired Say Hi plans from `AppStateV1`, reporting whether anything changed. */
export function pruneExpiredSayHiPlansState(
  state: AppStateV1,
  now: Date = new Date(),
): { next: AppStateV1; changed: boolean } {
  const existing = state.sayHiPlans ?? [];
  if (existing.length === 0) {
    return { next: state, changed: false };
  }
  const active = pruneExpiredSayHiPlanRecords(existing, now);
  if (active.length === existing.length) {
    return { next: state, changed: false };
  }
  return { next: withPlans(state, active), changed: true };
}

/**
 * Merges unexpired legacy per-key plans into `AppStateV1` during one-time client upgrade
 * without duplicating existing IDs or exceeding `MAX_SAVED_SAY_HI_PLANS`.
 */
export function mergeLegacySayHiPlansState(
  state: AppStateV1,
  legacyPlans: readonly SavedSayHiPlan[],
  now: Date = new Date(),
): { next: AppStateV1; migratedIds: string[] } {
  if (legacyPlans.length === 0) {
    return { next: state, migratedIds: [] };
  }

  const active = pruneExpiredSayHiPlanRecords(state.sayHiPlans, now);
  const seen = new Set(active.map((plan) => plan.id));
  const merged = [...active];
  const migratedIds: string[] = [];

  for (const legacy of legacyPlans) {
    if (legacy.workAt.getTime() <= now.getTime() || legacy.rows.length === 0) {
      migratedIds.push(legacy.id);
      continue;
    }
    if (seen.has(legacy.id)) {
      migratedIds.push(legacy.id);
      continue;
    }
    if (merged.length >= MAX_SAVED_SAY_HI_PLANS) {
      break;
    }
    seen.add(legacy.id);
    merged.push(serializeSayHiPlan(legacy));
    migratedIds.push(legacy.id);
  }

  if (merged.length === active.length && migratedIds.length === 0) {
    return { next: state, migratedIds: [] };
  }

  merged.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
  return {
    next: withPlans(state, merged),
    migratedIds,
  };
}
