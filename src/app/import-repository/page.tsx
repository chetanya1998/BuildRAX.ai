import type { Metadata } from "next";
import { LandingHeader } from "@/components/landing/landing-header";
import { RepositoryImporter } from "@/components/repository-import/repository-importer";

export const metadata: Metadata = {
  title: "Import a repository",
  description: "Map an existing codebase into a read-only BuildRAX architecture.",
};

export default function ImportRepositoryPage() {
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <LandingHeader />
    <RepositoryImporter />
  </>;
}
