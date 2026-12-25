import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/site";

/**
 * Web App Manifest for installed mobile & desktop copies, including OS launcher
 * shortcuts straight to Pocket (`/pocket`) and Interactive Demo (`/?demo=1`).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_CONFIG.name,
    short_name: SITE_CONFIG.name,
    description: SITE_CONFIG.shortDescription,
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
    shortcuts: [
      {
        name: "Open Pocket",
        short_name: "Pocket",
        description: "Jump straight to compact one-tap countdown cards",
        url: "/pocket",
        icons: [
          {
            src: "/icons/nextreset-192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
      {
        name: "Try Interactive Demo",
        short_name: "Try Demo",
        description: "Explore sample accounts and schedules without saving",
        url: "/?demo=1",
        icons: [
          {
            src: "/icons/nextreset-192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
    ],
  };
}
