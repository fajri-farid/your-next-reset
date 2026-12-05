"use client";

import Link from "next/link";
import { AtSign, Briefcase, Code2, Globe, Tag } from "lucide-react";
import { CURRENT_VERSION } from "@/config/releases";
import {
  getDeveloperLinks,
  SITE_CONFIG,
  type DeveloperLinkId,
} from "@/config/site";
import { getDictionary, type Locale } from "@/lib/i18n";

interface SiteFooterProps {
  locale: Locale;
}

function renderLinkIcon(id: DeveloperLinkId) {
  switch (id) {
    case "website":
      return <Globe className="size-3.5 shrink-0" aria-hidden="true" />;
    case "github":
      return <Code2 className="size-3.5 shrink-0" aria-hidden="true" />;
    case "linkedin":
      return <Briefcase className="size-3.5 shrink-0" aria-hidden="true" />;
    case "instagram":
      return <AtSign className="size-3.5 shrink-0" aria-hidden="true" />;
  }
}

/**
 * Application footer displaying local-first privacy assurance, release changelog link,
 * and creator profile links.
 */
export function SiteFooter({ locale }: SiteFooterProps) {
  const dict = getDictionary(locale);
  const developerLinks = getDeveloperLinks();

  return (
    <footer className="mt-10 flex flex-col gap-3.5 border-t border-border pt-5 text-xs text-ink-muted">
      <p>{dict.localOnlyNote}</p>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <span>
          {dict.builtByPrefix}{" "}
          <strong className="font-semibold text-ink">
            {SITE_CONFIG.developer.name}
          </strong>
        </span>

        <ul role="list" className="flex flex-wrap items-center gap-2">
          <li>
            <Link
              href="/changelog"
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-accent/60 hover:text-accent"
            >
              <Tag className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {dict.changelog} · v{CURRENT_VERSION}
              </span>
            </Link>
          </li>

          {developerLinks.map((link) => (
            <li key={link.id}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] font-medium text-ink transition-colors hover:border-accent/60 hover:text-accent"
              >
                {renderLinkIcon(link.id)}
                <span>{link.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
