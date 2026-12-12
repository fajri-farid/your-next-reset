import type { Metadata } from "next";
import { PocketPageView } from "@/features/pocket/components/PocketPageView";

export const metadata: Metadata = {
  title: "Pocket",
  description:
    "Compact AI quota reset companion for phones, side-panels, and floating desktop windows.",
};

export default function PocketPage() {
  return <PocketPageView />;
}
