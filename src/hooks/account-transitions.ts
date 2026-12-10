import { createAccountFromPreset } from "@/features/accounts/presets";
import type {
  AccountConfig,
  AccountWorkMode,
  AppStateV1,
  ProviderId,
  ShortWindowRule,
  UserPreferences,
  WeeklyWindowRule,
} from "@/features/accounts/types";
import { sanitizeLauncherUrl } from "@/lib/time/url-safety";

/** User-editable fields submitted from the Add/Edit Account modal. */
export interface AccountDraftInput {
  provider: ProviderId;
  label: string;
  launcherUrl: string | null;
  shortRule: ShortWindowRule;
  weeklyRule: WeeklyWindowRule;
  workMode?: AccountWorkMode;
  poolName?: string | null;
}

function normalizePoolName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 24);
  return cleaned.length > 0 ? cleaned : null;
}

/** Appends a newly configured account and selects it immediately. */
export function addAccountState(
  prev: AppStateV1,
  draft: AccountDraftInput,
  now: Date = new Date(),
): { next: AppStateV1; account: AccountConfig } {
  const base = createAccountFromPreset(draft.provider, {
    label: draft.label,
    launcherUrl: draft.launcherUrl,
    workMode: draft.workMode,
    poolName: draft.poolName,
    now,
  });
  const account: AccountConfig = {
    ...base,
    shortRule: { ...draft.shortRule },
    weeklyRule: { ...draft.weeklyRule },
  };

  return {
    account,
    next: {
      ...prev,
      accounts: [...prev.accounts, account],
      selectedAccountId: account.id,
    },
  };
}

/** Adds an account from a provider preset, appending `#2`, `#3`, ... on duplicates. */
export function quickAddPresetState(
  prev: AppStateV1,
  provider: ProviderId,
  now: Date = new Date(),
): { next: AppStateV1; account: AccountConfig } {
  const base = createAccountFromPreset(provider, { now });
  const sameProviderCount = prev.accounts.filter(
    (item) => item.provider === provider,
  ).length;
  const account: AccountConfig =
    sameProviderCount > 0
      ? { ...base, label: `${base.label} #${sameProviderCount + 1}` }
      : base;

  return {
    account,
    next: {
      ...prev,
      accounts: [...prev.accounts, account],
      selectedAccountId: account.id,
    },
  };
}

/** Updates an existing account's label, provider, launcher URL, and reset rules. */
export function updateAccountState(
  prev: AppStateV1,
  accountId: string,
  draft: AccountDraftInput,
): AppStateV1 {
  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;
      return {
        ...acc,
        provider: draft.provider,
        label: draft.label.trim().slice(0, 40) || acc.label,
        launcherUrl: sanitizeLauncherUrl(draft.launcherUrl),
        shortRule: { ...draft.shortRule },
        weeklyRule: { ...draft.weeklyRule },
        workMode: draft.workMode ?? acc.workMode ?? "relay",
        poolName:
          draft.poolName !== undefined
            ? normalizePoolName(draft.poolName)
            : (acc.poolName ?? null),
      };
    }),
  };
}

/** Updates an account's multi-account coordination mode (`relay`/`parallel`/`backup`) or pool label. */
export function updateAccountStrategyState(
  prev: AppStateV1,
  accountId: string,
  patch: { workMode?: AccountWorkMode; poolName?: string | null },
): AppStateV1 {
  return {
    ...prev,
    accounts: prev.accounts.map((acc) => {
      if (acc.id !== accountId) return acc;
      return {
        ...acc,
        workMode: patch.workMode ?? acc.workMode ?? "relay",
        poolName:
          patch.poolName !== undefined
            ? normalizePoolName(patch.poolName)
            : (acc.poolName ?? null),
      };
    }),
  };
}

/** Removes an account and falls back `selectedAccountId` to the first remaining account. */
export function deleteAccountState(
  prev: AppStateV1,
  accountId: string,
): AppStateV1 {
  const remaining = prev.accounts.filter((item) => item.id !== accountId);
  const nextSelected =
    prev.selectedAccountId === accountId
      ? remaining[0]?.id ?? null
      : prev.selectedAccountId;

  return {
    ...prev,
    accounts: remaining,
    selectedAccountId: nextSelected,
  };
}

/** Patches user preferences such as locale or bedtime. */
export function updatePreferencesState(
  prev: AppStateV1,
  patch: Partial<UserPreferences>,
): AppStateV1 {
  return {
    ...prev,
    preferences: {
      ...prev.preferences,
      ...patch,
    },
  };
}
