import type { MetadataRoute } from "next";
import { getPublicSiteOrigin } from "@/config/site";

/**
 * Crawler directives allowing public pages while excluding internal push API routes.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = getPublicSiteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: "/api/",
    },
    ...(origin ? { sitemap: `${origin.origin}/sitemap.xml` } : {}),
  };
}
