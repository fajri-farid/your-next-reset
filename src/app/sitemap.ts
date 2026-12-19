import type { MetadataRoute } from "next";
import { RELEASES } from "@/config/releases";
import { SITE_CONFIG, getPublicSiteOrigin } from "@/config/site";

/**
 * Static sitemap for public YourNextReset routes. Uses the latest release date
 * for deterministic prerendering under Next.js Cache Components.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getPublicSiteOrigin()?.origin ?? SITE_CONFIG.url;
  const lastModified = RELEASES[0]?.date ?? "2026-12-19";

  return [
    {
      url: `${baseUrl}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/pocket`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/changelog`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.6,
    },
  ];
}
