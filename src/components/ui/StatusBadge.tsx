import type { DerivedWindowStatus } from "@/features/accounts/types";

interface StatusBadgeProps {
  status: DerivedWindowStatus;
  label: string;
}

const STATUS_STYLES: Record<DerivedWindowStatus, string> = {
  READY:
    "border-status-ready/40 bg-status-ready/12 text-status-ready",
  ACTIVE:
    "border-status-active/40 bg-status-active/12 text-status-active",
  RESET_SOON:
    "border-status-soon/45 bg-status-soon/14 text-status-soon",
  HIT_LIMIT:
    "border-status-limit/45 bg-status-limit/14 text-status-limit",
};

export function StatusBadge({ status, label }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider uppercase ${STATUS_STYLES[status]}`}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}
