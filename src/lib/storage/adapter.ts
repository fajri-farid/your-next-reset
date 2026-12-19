import type { AppStateV1 } from "@/features/accounts/types";

export interface StorageLoadResult {
  state: AppStateV1;
  recoveredFromCorruption: boolean;
  unavailable?: boolean;
}

export interface StorageAdapter {
  load(): StorageLoadResult;
  save(state: AppStateV1): void;
  clear(): void;
}
