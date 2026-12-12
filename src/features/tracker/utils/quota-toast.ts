import type { ToastInput } from "@/components/ui/ToastProvider";
import type { AccountConfig } from "@/features/accounts/types";
import type { ParsedSmartQuotaPaste } from "@/features/tracker/engine/quota-paste";
import { getDictionary, type Locale } from "@/lib/i18n";
import { formatClockHHMM, formatWeekdayClock } from "@/lib/time/format";

/** Formats a bilingual toast payload after updating or clearing a window's `% left`. */
export function buildQuotaUpdateToast(params: {
  account: AccountConfig;
  scope: "short" | "weekly";
  remainingPct: number | null;
  locale: Locale;
}): ToastInput {
  const { account, scope, remainingPct, locale } = params;
  const dict = getDictionary(locale);
  const shortHours =
    Math.round((account.shortRule.durationMinutes / 60) * 10) / 10;
  const scopeTag =
    scope === "weekly"
      ? `${account.weeklyRule.durationDays}${locale === "id" ? "h" : "d"}`
      : `${shortHours}${locale === "id" ? "j" : "h"}`;

  if (remainingPct === null) {
    return {
      variant: "info",
      title: `${dict.toasts.quotaCleared} · ${account.label}`,
      body: scopeTag,
    };
  }

  return {
    variant: remainingPct === 0 ? "limit" : remainingPct <= 35 ? "soon" : "ready",
    title: `${dict.toasts.quotaUpdated} · ${account.label}`,
    body: `${scopeTag} · ${remainingPct}% ${dict.quota.leftSuffix}`,
  };
}

/** Formats a bilingual toast payload after applying a Smart Paste quota/reset bundle. */
export function buildSmartBundleToast(params: {
  account: AccountConfig | undefined;
  bundle: ParsedSmartQuotaPaste;
  forceHitLimit: boolean;
  locale: Locale;
}): ToastInput {
  const { account, bundle, forceHitLimit, locale } = params;
  const dict = getDictionary(locale);
  const parts: string[] = [];

  if (bundle.short?.resetsAt) {
    parts.push(
      `${dict.accountsSection.resetsAt} ${formatClockHHMM(bundle.short.resetsAt)}`,
    );
  }
  if (
    bundle.short?.remainingPct !== null &&
    bundle.short?.remainingPct !== undefined
  ) {
    parts.push(`${forceHitLimit ? 0 : bundle.short.remainingPct}% ${dict.quota.leftSuffix}`);
  }
  if (bundle.weekly?.resetsAt) {
    parts.push(formatWeekdayClock(bundle.weekly.resetsAt, locale));
  }
  if (
    bundle.weekly?.remainingPct !== null &&
    bundle.weekly?.remainingPct !== undefined
  ) {
    const weeklyTag = `${account?.weeklyRule.durationDays ?? 7}${locale === "id" ? "h" : "d"}`;
    parts.push(
      `${weeklyTag} ${bundle.weekly.remainingPct}% ${dict.quota.leftSuffix}`,
    );
  }

  const isHit =
    bundle.weekly?.remainingPct === 0 ||
    forceHitLimit ||
    Boolean(bundle.short?.suggestHitLimit) ||
    bundle.short?.remainingPct === 0;

  return {
    variant: isHit ? "limit" : "ready",
    title: `${dict.toasts.resetUpdated}${account ? ` · ${account.label}` : ""}`,
    body: parts.length > 0 ? parts.join(" · ") : undefined,
  };
}
