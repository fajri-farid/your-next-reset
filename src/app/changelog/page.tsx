import type { Metadata } from "next";
import { SITE_CONFIG, getPublicSiteOrigin } from "@/config/site";
import { ChangelogView } from "@/features/changelog/components/ChangelogView";

const changelogTitle = `Changelog · ${SITE_CONFIG.name}`;
const changelogDescription = "Public release history for YourNextReset.";
const hasPublicOrigin = getPublicSiteOrigin() !== null;

export const metadata: Metadata = {
  title: "Changelog",
  description: changelogDescription,
  alternates: hasPublicOrigin ? { canonical: "/changelog" } : undefined,
  openGraph: {
    type: "website",
    siteName: SITE_CONFIG.name,
    title: changelogTitle,
    description: changelogDescription,
    url: hasPublicOrigin ? "/changelog" : undefined,
  },
  twitter: {
    card: "summary_large_image",
    title: changelogTitle,
    description: changelogDescription,
  },
};

export default function ChangelogPage() {
  return <ChangelogView />;
}
