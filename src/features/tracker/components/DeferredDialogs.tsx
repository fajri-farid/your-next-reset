"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "lucide-react";

/** Show progress on slow connections without loading editor code on first paint. */
function PendingDialog() {
  return (
    <div role="status" aria-busy="true" className="fixed inset-0 z-50 grid place-items-center bg-black/30">
      <LoaderCircle aria-hidden="true" className="size-10 animate-spin rounded-full bg-surface p-2 text-ink motion-reduce:animate-none" />
    </div>
  );
}

export const QuickInputDialog = dynamic(
  () => import("./QuickInputDialog").then((mod) => mod.QuickInputDialog),
  { loading: PendingDialog },
);
export const AccountFormModal = dynamic(
  () => import("@/features/accounts/components/AccountFormModal").then((mod) => mod.AccountFormModal),
  { loading: PendingDialog },
);
export const GlobalResetModal = dynamic(
  () => import("./GlobalResetModal").then((mod) => mod.GlobalResetModal),
  { loading: PendingDialog },
);
export const AccountBonusResetModal = dynamic(
  () => import("./AccountBonusResetModal").then((mod) => mod.AccountBonusResetModal),
  { loading: PendingDialog },
);
