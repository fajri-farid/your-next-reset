"use client";

import { Lock, Unlink } from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";
import { buildPairingUrl, formatPairingCode } from "@/lib/sync/pairing-link";
import type { SyncSession } from "@/lib/sync/types";
import { formatClockHHMM } from "@/lib/time/format";
import { CopyActionButton } from "./CopyActionButton";
import { QrCodeSvg } from "./QrCodeSvg";

interface SyncConnectedPanelProps {
  locale: Locale;
  session: SyncSession;
  lastSyncedAt: Date | null;
  onDisconnect: () => void;
}

/**
 * Connected "Sync Pass" layout: single focal QR + full-width copy buttons side-by-side
 * on desktop (stacked neatly on mobile), compact live status pill, and quiet disconnect control.
 */
export function SyncConnectedPanel({
  locale,
  session,
  lastSyncedAt,
  onDisconnect,
}: SyncConnectedPanelProps) {
  const dict = getDictionary(locale).sync;
  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  const pairingUrl = origin ? buildPairingUrl(origin, session) : "";
  const pairingCode = formatPairingCode(session);

  return (
    <div className="flex flex-col gap-5">
      {/* Compact top bar: live pill on left, quiet disconnect action on right */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-status-ready/35 bg-status-ready/10 px-2.5 py-1 text-xs font-semibold text-status-ready">
          <span
            className="size-1.5 rounded-full bg-status-ready motion-safe:animate-pulse"
            aria-hidden="true"
          />
          <span>{dict.connectedLiveLabel}</span>
          {lastSyncedAt ? (
            <span className="font-mono text-[11px] font-medium text-status-ready/85 tabular-nums">
              · {formatClockHHMM(lastSyncedAt)}
            </span>
          ) : null}
        </span>

        <button
          type="button"
          onClick={onDisconnect}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-status-limit/10 hover:text-status-limit"
        >
          <Unlink className="size-3.5" aria-hidden="true" />
          <span>{dict.disconnectButton}</span>
        </button>
      </div>

      {/* Signature Sync Pass: viewfinder QR on left + tactile actions on right (stacks on mobile) */}
      {pairingUrl ? (
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-left">
          <QrCodeSvg value={pairingUrl} size={148} label={dict.qrCaption} />

          <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
            <div className="space-y-0.5">
              <p className="font-display text-base font-bold tracking-tight text-ink">
                {dict.connectedHeadline}
              </p>
              <p className="text-xs leading-relaxed text-ink-muted">
                {dict.connectedSubtitle}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <CopyActionButton
                textToCopy={pairingUrl}
                label={dict.copyLinkButton}
                copiedLabel={dict.copiedFeedback}
                failedLabel={dict.copyFailedFeedback}
                variant="primary"
                fullWidth
              />
              <CopyActionButton
                textToCopy={pairingCode}
                label={dict.copyCodeButton}
                copiedLabel={dict.copiedFeedback}
                failedLabel={dict.copyFailedFeedback}
                variant="secondary"
                fullWidth
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Quiet security note without heavy nested boxes */}
      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-muted">
        <Lock className="mt-0.5 size-3.5 shrink-0 text-ink-muted/80" aria-hidden="true" />
        <span>{dict.saveLinkReminder}</span>
      </p>
    </div>
  );
}
