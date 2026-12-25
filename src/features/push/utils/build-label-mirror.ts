import { PROVIDER_PRESETS } from "@/features/accounts/presets";
import type { AccountConfig, GlobalResetEvent, ProviderId } from "@/features/accounts/types";
import { SITE_CONFIG } from "@/config/site";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { PushLabelMirror } from "@/lib/push/client/label-mirror";

const PROVIDERS: ProviderId[] = ["claude", "chatgpt", "antigravity"];

/**
 * Builds the device-local mirror the service worker uses to turn id-only push payloads
 * into readable, localized notifications (e.g. "Claude Work is ready to use").
 */
export function buildPushLabelMirror(input: {
  accounts: readonly AccountConfig[];
  globalResets?: readonly GlobalResetEvent[];
  locale: Locale;
}): PushLabelMirror {
  const push = getDictionary(input.locale).push;
  const { shortSoon, shortReady, weeklySoon, weeklyReady, bonusExpiring,
    bonusScheduled, globalSoon, globalReady, sayHiPing, allAccounts, multiTitle, tapToOpen } = push;
  const strings = { shortSoon, shortReady, weeklySoon, weeklyReady, bonusExpiring,
    bonusScheduled, globalSoon, globalReady, sayHiPing, allAccounts, multiTitle, tapToOpen };
  return {
    v: 1,
    locale: input.locale,
    appName: SITE_CONFIG.name,
    strings,
    accounts: Object.fromEntries(
      input.accounts.map((account) => [account.id, { label: account.label, provider: account.provider }]),
    ),
    providers: Object.fromEntries(
      PROVIDERS.map((provider) => [provider, PROVIDER_PRESETS[provider].displayName]),
    ),
    globals: Object.fromEntries((input.globalResets ?? []).map((event) => [event.id, event.label])),
  };
}
