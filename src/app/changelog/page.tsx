import type { Metadata } from "next";
import { ChangelogView } from "@/features/changelog/components/ChangelogView";

export const metadata: Metadata = {
  title: "Changelog",
  description: "Public release history for YourNextReset.",
};

export default function ChangelogPage() {
  return <ChangelogView />;
}
