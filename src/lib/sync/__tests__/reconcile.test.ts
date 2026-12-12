import { describe, expect, it } from "vitest";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type { AccountConfig, AppStateV1 } from "@/features/accounts/types";
import { createDefaultAppState } from "@/lib/storage/validator";
import {
  areSyncedStatesEqual,
  computeSyncedPayloadFingerprint,
  decideRemoteSnapshotApplication,
  decideTwoWaySyncAction,
  mergeRemoteStatePreservingSelection,
} from "@/lib/sync/reconcile";
import { formatSyncTimestamp } from "@/lib/time/format";

function makeAccount(id: string, label: string, resetsAt: string | null): AccountConfig {
  const preset = PROVIDER_PRESETS.claude;
  return {
    id,
    provider: "claude",
    label,
    launcherUrl: preset.launcherUrl,
    shortRule: { ...preset.shortRule },
    weeklyRule: { ...preset.weeklyRule },
    state: {
      short: {
        startedAt: resetsAt ? "2026-12-10T10:00:00.000Z" : null,
        resetsAt,
        hitLimitAt: null,
        plannedStartAt: null,
        todayCompletedSlots: [],
      },
      weekly: {
        startedAt: null,
        resetsAt: null,
        hitLimitAt: null,
      },
    },
    workMode: "relay",
    poolName: null,
    createdAt: "2026-12-10T08:00:00.000Z",
  };
}

function makeState(
  accounts: AccountConfig[],
  updatedAt: string,
  selectedAccountId: string | null = accounts[0]?.id ?? null,
): AppStateV1 {
  const base = createDefaultAppState(new Date(updatedAt));
  return {
    ...base,
    accounts,
    selectedAccountId,
    updatedAt,
  };
}

describe("sync reconciliation", () => {
  it("treats states with identical accounts and preferences as equal even if selection or updatedAt differs", () => {
    const acc1 = makeAccount("acc-1", "Claude Pro", null);
    const acc2 = makeAccount("acc-2", "Claude Work", null);

    const local = makeState([acc1, acc2], "2026-12-10T10:05:00.000Z", "acc-1");
    const remote = makeState([acc1, acc2], "2026-12-10T10:00:00.000Z", "acc-2");

    expect(areSyncedStatesEqual(local, remote)).toBe(true);
    expect(computeSyncedPayloadFingerprint(local)).toBe(
      computeSyncedPayloadFingerprint(remote),
    );
  });

  it("applies realtime remote updates even when local device clock is ahead (clock skew)", () => {
    const localAcc = makeAccount("acc-1", "Claude Pro", null);
    const remoteAcc = makeAccount("acc-1", "Claude Pro", "2026-12-10T15:00:00.000Z");

    // Device B clock is 10 minutes ahead of Device A
    const local = makeState([localAcc], "2026-12-10T10:15:00.000Z");
    const remote = makeState([remoteAcc], "2026-12-10T10:05:00.000Z");

    const decision = decideRemoteSnapshotApplication({
      localState: local,
      remoteState: remote,
      remoteUpdatedAtMs: Date.parse("2026-12-10T10:05:00.000Z"),
      lastAppliedRemoteAtMs: Date.parse("2026-12-10T09:50:00.000Z"),
      hasUnpushedLocalEdits: false,
      source: "realtime",
    });

    expect(decision).toEqual({ apply: true, reason: "realtime_remote_update" });
  });

  it("applies auto_pull updates on reload/wake when local has no unpushed offline edits", () => {
    const localAcc = makeAccount("acc-1", "Claude Pro", null);
    const remoteAcc = makeAccount("acc-1", "Claude Pro", "2026-12-10T15:00:00.000Z");

    const local = makeState([localAcc], "2026-12-10T10:20:00.000Z");
    const remote = makeState([remoteAcc], "2026-12-10T10:05:00.000Z");

    const decision = decideRemoteSnapshotApplication({
      localState: local,
      remoteState: remote,
      remoteUpdatedAtMs: Date.parse("2026-12-10T10:05:00.000Z"),
      lastAppliedRemoteAtMs: null,
      hasUnpushedLocalEdits: false,
      source: "auto_pull",
    });

    expect(decision).toEqual({ apply: true, reason: "clean_local_pull" });
  });

  it("keeps newer offline local edits during auto_pull until pushed", () => {
    const localAcc = makeAccount("acc-1", "Claude Edited Offline", "2026-12-10T16:00:00.000Z");
    const remoteAcc = makeAccount("acc-1", "Claude Old", null);

    const local = makeState([localAcc], "2026-12-10T11:00:00.000Z");
    const remote = makeState([remoteAcc], "2026-12-10T10:00:00.000Z");

    const decision = decideRemoteSnapshotApplication({
      localState: local,
      remoteState: remote,
      remoteUpdatedAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
      lastAppliedRemoteAtMs: null,
      hasUnpushedLocalEdits: true,
      source: "auto_pull",
    });

    expect(decision).toEqual({ apply: false, reason: "local_offline_edit_newer" });
  });

  it("forces applying remote on manual_pull when content differs, and reports already_equal when identical", () => {
    const localAcc = makeAccount("acc-1", "Claude Local", "2026-12-10T16:00:00.000Z");
    const remoteAcc = makeAccount("acc-1", "Claude Cloud", "2026-12-10T15:00:00.000Z");

    const local = makeState([localAcc], "2026-12-10T11:00:00.000Z");
    const remote = makeState([remoteAcc], "2026-12-10T10:00:00.000Z");

    expect(
      decideRemoteSnapshotApplication({
        localState: local,
        remoteState: remote,
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        hasUnpushedLocalEdits: true,
        source: "manual_pull",
      }),
    ).toEqual({ apply: true, reason: "manual_force" });

    expect(
      decideRemoteSnapshotApplication({
        localState: local,
        remoteState: makeState([localAcc], "2026-12-10T09:00:00.000Z"),
        remoteUpdatedAtMs: Date.parse("2026-12-10T09:00:00.000Z"),
        lastAppliedRemoteAtMs: null,
        hasUnpushedLocalEdits: false,
        source: "manual_pull",
      }),
    ).toEqual({ apply: false, reason: "already_equal" });
  });

  it("preserves local selectedAccountId when applying remote snapshot if account still exists", () => {
    const acc1 = makeAccount("acc-1", "Claude 1", null);
    const acc2 = makeAccount("acc-2", "Claude 2", null);
    const local = makeState([acc1, acc2], "2026-12-10T10:00:00.000Z", "acc-2");
    const remote = makeState([acc1, acc2], "2026-12-10T10:05:00.000Z", "acc-1");

    const merged = mergeRemoteStatePreservingSelection(local, remote);
    expect(merged.selectedAccountId).toBe("acc-2");

    const remoteRemoved = makeState([acc1], "2026-12-10T10:06:00.000Z", "acc-1");
    expect(
      mergeRemoteStatePreservingSelection(local, remoteRemoved).selectedAccountId,
    ).toBe("acc-1");
  });

  it("formats same-day sync timestamps as HH:MM and earlier days with weekday", () => {
    const now = new Date(2026, 11, 10, 20, 45, 0);
    const sameDay = new Date(2026, 11, 10, 14, 5, 0);
    const prevDay = new Date(2026, 11, 9, 22, 15, 0);

    expect(formatSyncTimestamp(sameDay, now, "en")).toBe("14:05");
    expect(formatSyncTimestamp(prevDay, now, "en")).toMatch(/22:15/);
    expect(formatSyncTimestamp(prevDay, now, "en")).not.toBe("22:15");
  });

  it("decides two-way sync action accurately across empty cloud, equal states, local edits, and remote updates", () => {
    const baseAcc = makeAccount("acc-1", "Claude Pro", null);
    const localEditedAcc = makeAccount(
      "acc-1",
      "Claude Pro",
      "2026-12-10T15:00:00.000Z",
    );
    const remoteEditedAcc = makeAccount(
      "acc-1",
      "Claude Pro",
      "2026-12-10T16:00:00.000Z",
    );

    const local = makeState([localEditedAcc], "2026-12-10T10:05:00.000Z");
    const remoteSame = makeState([localEditedAcc], "2026-12-10T10:00:00.000Z");
    const remoteDifferent = makeState([remoteEditedAcc], "2026-12-10T10:10:00.000Z");
    const remoteOld = makeState([baseAcc], "2026-12-10T10:00:00.000Z");

    // 1. Missing cloud doc -> push local state to initialize room.
    expect(
      decideTwoWaySyncAction({
        localState: local,
        remoteState: null,
        remoteUpdatedAtMs: null,
        lastAppliedRemoteAtMs: null,
        hasUnpushedLocalEdits: false,
      }),
    ).toBe("push");

    // 2. Identical synced payloads -> noop.
    expect(
      decideTwoWaySyncAction({
        localState: local,
        remoteState: remoteSame,
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        hasUnpushedLocalEdits: false,
      }),
    ).toBe("noop");

    // 3. Clean local device with newer cloud changes -> pull even if local clock is ahead.
    expect(
      decideTwoWaySyncAction({
        localState: makeState([baseAcc], "2026-12-10T10:25:00.000Z"),
        remoteState: remoteDifferent,
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:10:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T09:50:00.000Z"),
        hasUnpushedLocalEdits: false,
      }),
    ).toBe("pull");

    // 4. Unpushed local edit when cloud hasn't moved -> push even if local clock lags.
    expect(
      decideTwoWaySyncAction({
        localState: makeState([localEditedAcc], "2026-12-10T09:55:00.000Z"),
        remoteState: remoteOld,
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        hasUnpushedLocalEdits: true,
      }),
    ).toBe("push");

    // 5. True offline divergence (both changed) -> newer timestamp wins.
    expect(
      decideTwoWaySyncAction({
        localState: makeState([localEditedAcc], "2026-12-10T10:05:00.000Z"),
        remoteState: remoteDifferent,
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:10:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T09:50:00.000Z"),
        hasUnpushedLocalEdits: true,
      }),
    ).toBe("pull");
  });
});
