import type { Metadata } from "next";
import { SITE_CONFIG, getPublicSiteOrigin } from "@/config/site";
import { PocketPageView } from "@/features/pocket/components/PocketPageView";

const pocketTitle = `Pocket · ${SITE_CONFIG.name}`;
const pocketDescription =
  "Compact AI quota reset companion for phones, side-panels, and floating desktop windows.";
const hasPublicOrigin = getPublicSiteOrigin() !== null;

export const metadata: Metadata = {
  title: "Pocket",
  description: pocketDescription,
  alternates: hasPublicOrigin ? { canonical: "/pocket" } : undefined,
  openGraph: {
    type: "website",
    siteName: SITE_CONFIG.name,
    title: pocketTitle,
    description: pocketDescription,
    url: hasPublicOrigin ? "/pocket" : undefined,
  },
  twitter: {
    card: "summary_large_image",
    title: pocketTitle,
    description: pocketDescription,
  },
};

export default function PocketPage() {
  return <PocketPageView />;
}
