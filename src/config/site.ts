import { sanitizeLauncherUrl } from "@/lib/time/url-safety";

export type DeveloperLinkId = "website" | "github" | "linkedin" | "instagram";

export interface DeveloperLink {
  id: DeveloperLinkId;
  label: string;
  href: string;
}

/** Public site metadata and creator links for YourNextReset. */
export const SITE_CONFIG = {
  name: "YourNextReset",
  shortDescription:
    "Track 5-hour and 7-day AI quota resets and plan your standby windows across Claude, ChatGPT, and Gemini Antigravity.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://yournextreset.example.com",
  defaultLocale: "en" as const,
  developer: {
    name: "Fajri Farid",
    fullName: "Muh. Fajri Farid",
    website: "https://fajrifarid.com",
    github: "https://github.com/fajri-farid",
    linkedin: "https://www.linkedin.com/in/muhfajrifarid/",
    instagram: "https://www.instagram.com/fajri_farid/",
  },
} as const;

/**
 * Returns validated public `https://` creator links ready for rendering in the footer.
 */
export function getDeveloperLinks(): DeveloperLink[] {
  const candidates: DeveloperLink[] = [
    { id: "website", label: "fajrifarid.com", href: SITE_CONFIG.developer.website },
    { id: "github", label: "GitHub", href: SITE_CONFIG.developer.github },
    { id: "linkedin", label: "LinkedIn", href: SITE_CONFIG.developer.linkedin },
    { id: "instagram", label: "Instagram", href: SITE_CONFIG.developer.instagram },
  ];

  return candidates.flatMap((item) => {
    const safeHref = sanitizeLauncherUrl(item.href);
    return safeHref ? [{ ...item, href: safeHref }] : [];
  });
}
