import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/site";

/** Uses the public site name for shortcuts and installed copies of the app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_CONFIG.name,
    short_name: SITE_CONFIG.name,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#090b0f",
    icons: [
      {
        src: "/icons/nextreset-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/nextreset-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/nextreset-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
