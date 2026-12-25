import { describe, expect, it } from "vitest";
import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type {
  AccountConfig,
  AppStateV1,
  GlobalResetEvent,
} from "@/features/accounts/types";
import { createDefaultAppState } from "@/lib/storage/validator";
import {
  areSyncedStatesEqual,
  computeSyncedPayloadFingerprint,
  decidePocketPullAction,
  decideRemoteSnapshotApplication,
  decideTwoWaySyncAction,
  hasCloudChangedSinceLastSync,
  hasUnsyncedPayloadChanges,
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

function makeGlobalReset(id: string, resetsAt: string): GlobalResetEvent {
  return {
    id,
    target: "all",
    scope: "both",
    resetsAt,
    label: "Weekend global reset",
    createdAt: "2026-12-10T08:00:00.000Z",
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

  it("includes globalResets in payload fingerprint while normalizing empty arrays against undefined", () => {
    const accWithEmptyBonuses: AccountConfig = {
      ...makeAccount("acc-1", "Claude Pro", null),
      bonusResets: [],
    };
    const accWithoutBonuses = makeAccount("acc-1", "Claude Pro", null);

    const stateEmptyArrays: AppStateV1 = {
      ...makeState([accWithEmptyBonuses], "2026-12-10T10:05:00.000Z"),
      globalResets: [],
    };
    const stateUndefinedArrays = makeState(
      [accWithoutBonuses],
      "2026-12-10T10:00:00.000Z",
    );

    // Deleting the last bonus/global reset leaves `[]` in memory while storage normalization omits the key.
    expect(areSyncedStatesEqual(stateEmptyArrays, stateUndefinedArrays)).toBe(
      true,
    );

    const stateWithGlobal: AppStateV1 = {
      ...stateUndefinedArrays,
      globalResets: [makeGlobalReset("global-1", "2026-12-14T00:00:00.000Z")],
    };
    expect(areSyncedStatesEqual(stateUndefinedArrays, stateWithGlobal)).toBe(
      false,
    );
  });

  it("detects unsynced payload changes via fingerprint instead of false-positive updatedAt bumps", () => {
    const acc = makeAccount("acc-1", "Claude Pro", null);
    const baseline = makeState([acc], "2026-12-10T10:00:00.000Z");
    const baselineFp = computeSyncedPayloadFingerprint(baseline);

    const bumpedTimestampOnly = makeState([acc], "2026-12-10T10:05:00.000Z");
    expect(
      hasUnsyncedPayloadChanges({
        localState: bumpedTimestampOnly,
        session: {
          lastSyncedFingerprint: baselineFp,
          lastSyncedStateUpdatedAt: "2026-12-10T10:00:00.000Z",
        },
      }),
    ).toBe(false);

    const edited = makeState(
      [makeAccount("acc-1", "Claude Pro", "2026-12-10T15:00:00.000Z")],
      "2026-12-10T10:05:00.000Z",
    );
    expect(
      hasUnsyncedPayloadChanges({
        localState: edited,
        session: {
          lastSyncedFingerprint: baselineFp,
          lastSyncedStateUpdatedAt: "2026-12-10T10:00:00.000Z",
        },
      }),
    ).toBe(true);
  });

  it("applies realtime remote updates via IV change even when sender clock lags behind receiver (clock skew)", () => {
    const localAcc = makeAccount("acc-1", "Claude Pro", null);
    const remoteAcc = makeAccount(
      "acc-1",
      "Claude Pro",
      "2026-12-10T15:00:00.000Z",
    );

    const local = makeState([localAcc], "2026-12-10T10:15:00.000Z");
    const remote = makeState([remoteAcc], "2026-12-10T10:05:00.000Z");

    // Receiver previously wrote with a fast clock (`10:15`), then sender with a slower clock wrote at `10:05` with a new IV.
    const decision = decideRemoteSnapshotApplication({
      localState: local,
      remoteState: remote,
      remoteUpdatedAtMs: Date.parse("2026-12-10T10:05:00.000Z"),
      lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:15:00.000Z"),
      remoteIv: "iv_laptop_new_write",
      lastAppliedCloudIv: "iv_phone_prev_write",
      hasUnpushedLocalEdits: false,
      source: "realtime",
    });

    expect(decision).toEqual({ apply: true, reason: "realtime_remote_update" });

    // Same IV already applied -> ignored cleanly.
    expect(
      decideRemoteSnapshotApplication({
        localState: local,
        remoteState: remote,
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:20:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:15:00.000Z"),
        remoteIv: "iv_same",
        lastAppliedCloudIv: "iv_same",
        hasUnpushedLocalEdits: false,
        source: "realtime",
      }),
    ).toEqual({ apply: false, reason: "already_equal" });
  });

  it("detects cloud changes via IV regardless of whether phone clock is slower or faster than laptop", () => {
    // Laptop wrote with slower clock (`10:00:00`), phone previously wrote with faster clock (`10:00:08`), but IV changed.
    expect(
      hasCloudChangedSinceLastSync({
        remoteIv: "iv_from_laptop",
        lastSyncedCloudIv: "iv_from_phone",
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:00:08.000Z"),
      }),
    ).toBe(true);

    // Same IV -> cloud did NOT move, even if timestamps look weird.
    expect(
      hasCloudChangedSinceLastSync({
        remoteIv: "iv_unchanged",
        lastSyncedCloudIv: "iv_unchanged",
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:05:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
      }),
    ).toBe(false);
  });

  it("applies auto_pull updates on reload/wake when local has no unpushed offline edits", () => {
    const localAcc = makeAccount("acc-1", "Claude Pro", null);
    const remoteAcc = makeAccount(
      "acc-1",
      "Claude Pro",
      "2026-12-10T15:00:00.000Z",
    );

    const local = makeState([localAcc], "2026-12-10T10:20:00.000Z");
    const remote = makeState([remoteAcc], "2026-12-10T10:05:00.000Z");

    const decision = decideRemoteSnapshotApplication({
      localState: local,
      remoteState: remote,
      remoteUpdatedAtMs: Date.parse("2026-12-10T10:05:00.000Z"),
      lastAppliedRemoteAtMs: null,
      remoteIv: "iv_cloud_latest",
      lastAppliedCloudIv: "iv_old",
      hasUnpushedLocalEdits: false,
      source: "auto_pull",
    });

    expect(decision).toEqual({ apply: true, reason: "clean_local_pull" });
  });

  it("keeps newer offline local edits during auto_pull when cloud IV has not changed", () => {
    const localAcc = makeAccount(
      "acc-1",
      "Claude Edited Offline",
      "2026-12-10T16:00:00.000Z",
    );
    const remoteAcc = makeAccount("acc-1", "Claude Old", null);

    // Even if phone clock is 5s slower than cloud's previous write, unchanged IV preserves the phone's offline edit.
    const local = makeState([localAcc], "2026-12-10T09:59:55.000Z");
    const remote = makeState([remoteAcc], "2026-12-10T10:00:00.000Z");

    const decision = decideRemoteSnapshotApplication({
      localState: local,
      remoteState: remote,
      remoteUpdatedAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
      lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
      remoteIv: "iv_unchanged",
      lastAppliedCloudIv: "iv_unchanged",
      hasUnpushedLocalEdits: true,
      source: "auto_pull",
    });

    expect(decision).toEqual({ apply: false, reason: "local_offline_edit_newer" });
  });

  it("forces applying remote on manual_pull when content differs, and reports already_equal when identical", () => {
    const localAcc = makeAccount(
      "acc-1",
      "Claude Local",
      "2026-12-10T16:00:00.000Z",
    );
    const remoteAcc = makeAccount(
      "acc-1",
      "Claude Cloud",
      "2026-12-10T15:00:00.000Z",
    );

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

  it("enforces pull-only semantics for Pocket Refresh without ever returning push", () => {
    const localStale = makeState(
      [makeAccount("acc-1", "Claude Stale", null)],
      "2026-12-10T12:00:00.000Z",
    );
    const remoteLatest = makeState(
      [makeAccount("acc-1", "Claude Latest", "2026-12-10T17:00:00.000Z")],
      "2026-12-10T11:50:00.000Z",
    );

    // 1. Missing cloud doc or identical payload -> up_to_date (never pushes).
    expect(
      decidePocketPullAction({
        localState: localStale,
        remoteState: null,
        hasUnpushedLocalEdits: true,
      }),
    ).toBe("up_to_date");

    expect(
      decidePocketPullAction({
        localState: localStale,
        remoteState: makeState(
          [makeAccount("acc-1", "Claude Stale", null)],
          "2026-12-10T09:00:00.000Z",
        ),
        hasUnpushedLocalEdits: true,
      }),
    ).toBe("up_to_date");

    // 2. Clean local state -> pulls remote even if local clock was ahead.
    expect(
      decidePocketPullAction({
        localState: localStale,
        remoteState: remoteLatest,
        hasUnpushedLocalEdits: false,
      }),
    ).toBe("pull");

    // 3. Unsent local edits while cloud differs -> pauses for user confirmation instead of overwriting cloud or local.
    expect(
      decidePocketPullAction({
        localState: localStale,
        remoteState: remoteLatest,
        hasUnpushedLocalEdits: true,
      }),
    ).toBe("confirm_needed");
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

  it("decides two-way sync action accurately across empty cloud, equal states, IV-tracked local edits, and remote updates", () => {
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
    const remoteDifferent = makeState(
      [remoteEditedAcc],
      "2026-12-10T10:10:00.000Z",
    );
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
        remoteIv: "iv_1",
        lastSyncedCloudIv: "iv_1",
        hasUnpushedLocalEdits: false,
      }),
    ).toBe("noop");

    // 3. Clean local device with newer cloud changes -> pull even if local clock is ahead.
    expect(
      decideTwoWaySyncAction({
        localState: makeState([baseAcc], "2026-12-10T10:25:00.000Z"),
        remoteState: remoteDifferent,
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:10:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:25:00.000Z"),
        remoteIv: "iv_laptop_2",
        lastSyncedCloudIv: "iv_phone_1",
        hasUnpushedLocalEdits: false,
      }),
    ).toBe("pull");

    // 4. Unpushed local edit when cloud IV hasn't moved -> push even if phone clock lags.
    expect(
      decideTwoWaySyncAction({
        localState: makeState([localEditedAcc], "2026-12-10T09:55:00.000Z"),
        remoteState: remoteOld,
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:00:00.000Z"),
        remoteIv: "iv_1",
        lastSyncedCloudIv: "iv_1",
        hasUnpushedLocalEdits: true,
      }),
    ).toBe("push");

    // 5. Clock skew guard: when laptop updated cloud with a slower clock (`10:08` < phone's last `10:10`)
    // but a new IV (`iv_2` !== `iv_1`), cloudChangedSinceLastSync is true instead of blindly pushing!
    expect(
      decideTwoWaySyncAction({
        localState: makeState([localEditedAcc], "2026-12-10T10:05:00.000Z"),
        remoteState: makeState([remoteEditedAcc], "2026-12-10T10:08:00.000Z"),
        remoteUpdatedAtMs: Date.parse("2026-12-10T10:08:00.000Z"),
        lastAppliedRemoteAtMs: Date.parse("2026-12-10T10:10:00.000Z"),
        remoteIv: "iv_2",
        lastSyncedCloudIv: "iv_1",
        hasUnpushedLocalEdits: true,
      }),
    ).toBe("pull");
  });

  it("includes sayHiPlans in synced payload fingerprint and normalizes empty arrays", () => {
    const baseAcc = makeAccount("acc-1", "Claude", null);
    const withoutPlans = makeState([baseAcc], "2026-12-25T10:00:00.000Z");
    const emptyPlans = { ...withoutPlans, sayHiPlans: [] };
    const withPlan = {
      ...withoutPlans,
      sayHiPlans: [
        {
          id: "plan-1",
          workAt: "2026-12-25T18:00:00.000Z",
          savedAt: "2026-12-25T10:00:00.000Z",
          rows: [
            {
              account: { id: "acc-1", label: "Claude", provider: "claude" as const },
              kind: "say-hi" as const,
              pingAt: "2026-12-25T14:00:00.000Z",
              resetAt: "2026-12-25T19:00:00.000Z",
              unlockAt: null,
              targetResetAt: "2026-12-25T19:00:00.000Z",
            },
          ],
        },
      ],
    };

    expect(areSyncedStatesEqual(withoutPlans, emptyPlans)).toBe(true);
    expect(areSyncedStatesEqual(withoutPlans, withPlan)).toBe(false);
  });
});
