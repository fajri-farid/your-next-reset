import { AlertTriangle } from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { StorageIssue } from "@/lib/storage/local-storage-adapter";

/** Keep storage failures visible until resolved. Destructive choices require confirmation. */
export function StorageNotice({ issue, locale, onResolve }: {
  issue: StorageIssue | null;
  locale: Locale;
  onResolve: () => void;
}) {
  if (!issue) return null;
  const copy = getDictionary(locale).storage[issue];
  return (
    <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-status-limit/45 bg-status-limit/12 p-3 text-sm text-ink">
      <AlertTriangle className="size-5 text-status-limit" aria-hidden="true" />
      <span className="min-w-40 flex-1">{copy.message}</span>
      <button type="button" className="min-h-11 rounded-lg border border-border bg-surface px-3 font-semibold"
        onClick={() => { if (!copy.confirm || window.confirm(copy.confirm)) onResolve(); }}>
        {copy.action}
      </button>
    </div>
  );
}
