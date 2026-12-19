"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { RELEASES } from "@/config/releases";
import { getDictionary, type Locale } from "@/lib/i18n";
import { LocalStorageAdapter } from "@/lib/storage/local-storage-adapter";

/**
 * Bilingual public release history view synced with the user's saved locale preference.
 */
export function ChangelogView() {
  const adapterRef = useRef<LocalStorageAdapter | null>(null);
  const [locale, setLocale] = useState<Locale>("en");
  const dict = getDictionary(locale);
  const [unsaved, setUnsaved] = useState(false);

  useEffect(() => {
    const adapter = new LocalStorageAdapter();
    adapterRef.current = adapter;

    const frame = requestAnimationFrame(() => {
      const loaded = adapter.load();
      setLocale(loaded.state.preferences.locale);
      document.documentElement.lang = loaded.state.preferences.locale;
    });

    return () => cancelAnimationFrame(frame);
  }, []);

  const handleChangeLocale = (nextLocale: Locale) => {
    setLocale(nextLocale);
    document.documentElement.lang = nextLocale;
    setUnsaved(adapterRef.current?.savePreferences({ locale: nextLocale }) !== null);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
      <SiteHeader
        locale={locale}
        onChangeLocale={handleChangeLocale}
        showBackLink
      />

      {unsaved && (
        <p role="alert" className="mt-4 text-sm text-ink">
          {locale === "id" ? "Pilihan bahasa belum tersimpan." : "Language choice not saved."}
          <button type="button" className="ml-2 min-h-11 underline" onClick={() => handleChangeLocale(locale)}>
            {dict.storage.unavailable.action}
          </button>
        </p>
      )}

      <main className="mt-8 flex flex-1 flex-col gap-6">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
            {dict.changelogPage.eyebrow}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {dict.changelogPage.title}
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            {dict.changelogPage.subtitle}
          </p>
        </div>

        <div className="flex flex-col gap-5">
          {RELEASES.map((release) => {
            const notes = locale === "id" ? release.id : release.en;
            const bulletItems = [
              ...notes.added,
              ...(notes.improved ?? []),
              ...(notes.fixed ?? []),
            ];
            return (
              <article key={release.version} className="nr-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                  <div className="flex items-center gap-2.5">
                    <h3 className="font-mono text-lg font-bold text-ink">
                      v{release.version}
                    </h3>
                    {release.isLatest ? (
                      <span className="rounded-full border border-status-ready/40 bg-status-ready/12 px-2.5 py-0.5 font-mono text-[11px] font-bold text-ink uppercase">
                        {dict.changelogPage.latestBadge}
                      </span>
                    ) : null}
                  </div>
                  <time
                    dateTime={release.date}
                    className="font-mono text-xs text-ink-muted"
                  >
                    {release.date}
                  </time>
                </div>

                <p className="mt-4 text-sm text-ink">{notes.summary}</p>

                <ul className="mt-4 flex flex-col gap-2 text-sm text-ink-muted">
                  {bulletItems.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span
                        className="mt-2 size-1.5 shrink-0 rounded-full bg-accent"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
