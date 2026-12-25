"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { AccountAdvancedRules } from "@/features/accounts/components/AccountAdvancedRules";
import {
  PROVIDER_PRESETS,
  suggestNextAccountLabel,
} from "@/features/accounts/presets";
import type {
  AccountConfig,
  ProviderId,
  RoundingMode,
  WindowTriggerMode,
} from "@/features/accounts/types";
import type { AccountDraftInput } from "@/hooks/use-nextreset-state";
import { getDictionary, type Locale } from "@/lib/i18n";
import { sanitizeLauncherUrl } from "@/lib/time/url-safety";

interface AccountFormModalProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  editingAccount: AccountConfig | null;
  existingAccounts?: readonly AccountConfig[];
  onSave: (draft: AccountDraftInput, editingId: string | null) => void;
}

const PROVIDERS: ProviderId[] = ["claude", "chatgpt", "antigravity"];

/**
 * Modal for creating or editing a tracked AI account.
 * Defaults to a minimal 2-field form (platform preset + label) with custom rules collapsed.
 */
export function AccountFormModal({
  open,
  onClose,
  locale,
  editingAccount,
  existingAccounts = [],
  onSave,
}: AccountFormModalProps) {
  const dict = getDictionary(locale).accountModal;

  const initialPreset = editingAccount
    ? PROVIDER_PRESETS[editingAccount.provider]
    : PROVIDER_PRESETS.claude;

  const [provider, setProvider] = useState<ProviderId>(
    editingAccount?.provider ?? "claude",
  );
  const [label, setLabel] = useState(
    () =>
      editingAccount?.label ??
      suggestNextAccountLabel("claude", existingAccounts),
  );
  const [shortHours, setShortHours] = useState(
    String(
      Math.round(
        ((editingAccount?.shortRule.durationMinutes ??
          initialPreset.shortRule.durationMinutes) /
          60) *
          10,
      ) / 10,
    ),
  );
  const [rounding, setRounding] = useState<RoundingMode>(
    editingAccount?.shortRule.rounding ?? initialPreset.shortRule.rounding,
  );
  const [triggerMode, setTriggerMode] = useState<WindowTriggerMode>(
    editingAccount?.shortRule.triggerMode ?? initialPreset.shortRule.triggerMode,
  );
  const [weeklyEnabled, setWeeklyEnabled] = useState(
    editingAccount?.weeklyRule.enabled ?? initialPreset.weeklyRule.enabled,
  );
  const [launcherUrl, setLauncherUrl] = useState(
    editingAccount?.launcherUrl ?? initialPreset.launcherUrl ?? "",
  );
  const [urlError, setUrlError] = useState(false);

  const handleSelectPreset = (nextProvider: ProviderId) => {
    const preset = PROVIDER_PRESETS[nextProvider];
    const currentSuggested = suggestNextAccountLabel(provider, existingAccounts);
    setProvider(nextProvider);
    if (!editingAccount) {
      // Only replace the default suggestion so a custom name the user already typed stays intact.
      const trimmedLabel = label.trim();
      if (trimmedLabel.length === 0 || trimmedLabel === currentSuggested) {
        setLabel(suggestNextAccountLabel(nextProvider, existingAccounts));
      }
      setShortHours(String(preset.shortRule.durationMinutes / 60));
      setRounding(preset.shortRule.rounding);
      setTriggerMode(preset.shortRule.triggerMode);
      setWeeklyEnabled(preset.weeklyRule.enabled);
      setLauncherUrl(preset.launcherUrl ?? "");
      setUrlError(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = launcherUrl.trim();
    if (trimmedUrl && !sanitizeLauncherUrl(trimmedUrl)) {
      setUrlError(true);
      return;
    }

    const parsedHours = Number(shortHours);
    const durationMinutes = Number.isFinite(parsedHours)
      ? Math.min(1440, Math.max(30, Math.round(parsedHours * 60)))
      : 300;
    const fallbackLabel = editingAccount
      ? editingAccount.label
      : suggestNextAccountLabel(provider, existingAccounts);

    onSave(
      {
        provider,
        label: label.trim() || fallbackLabel,
        launcherUrl: trimmedUrl ? sanitizeLauncherUrl(trimmedUrl) : null,
        shortRule: {
          durationMinutes,
          rounding,
          triggerMode,
        },
        weeklyRule: {
          enabled: weeklyEnabled,
          durationDays: editingAccount?.weeklyRule.durationDays ?? 7,
          triggerMode: editingAccount
            ? editingAccount.weeklyRule.triggerMode
            : triggerMode,
        },
        workMode: editingAccount?.workMode ?? "relay",
        poolName: editingAccount?.poolName ?? null,
      },
      editingAccount?.id ?? null,
    );
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingAccount ? dict.editTitle : dict.addTitle}
      closeLabel={dict.close}
    >
      <form onSubmit={handleSubmit}>
        <div className="flex flex-col gap-4 px-5 py-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-ink">
              {dict.presetLabel}
            </span>
            <div className="flex flex-wrap gap-2">
              {PROVIDERS.map((p) => {
                const preset = PROVIDER_PRESETS[p];
                const selected = provider === p;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectPreset(p)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? "border-accent bg-accent/15 text-ink"
                        : "border-border bg-surface-muted text-ink-muted hover:text-ink"
                    }`}
                  >
                    {preset.displayName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="nr-acc-label" className="text-xs font-semibold text-ink">
              {dict.accountLabel}
            </label>
            <input
              id="nr-acc-label"
              name="accountLabel"
              type="text"
              maxLength={40}
              required
              enterKeyHint="done"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={dict.accountPlaceholder}
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70"
            />
          </div>

          <AccountAdvancedRules
            dict={dict}
            shortHours={shortHours}
            onChangeShortHours={setShortHours}
            rounding={rounding}
            onChangeRounding={setRounding}
            triggerMode={triggerMode}
            onChangeTriggerMode={setTriggerMode}
            weeklyEnabled={weeklyEnabled}
            onChangeWeeklyEnabled={setWeeklyEnabled}
            launcherUrl={launcherUrl}
            onChangeLauncherUrl={(value) => {
              setLauncherUrl(value);
              if (urlError) setUrlError(false);
            }}
            urlError={urlError}
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-border bg-surface-muted px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface"
          >
            {dict.cancel}
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <Check className="size-3.5" aria-hidden="true" />
            {editingAccount ? dict.saveChanges : dict.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
