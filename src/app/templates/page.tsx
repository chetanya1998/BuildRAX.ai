import type { Metadata } from "next";
import { ArrowRight } from "@phosphor-icons/react/ssr";
import { Suspense } from "react";
import { LandingHeader } from "@/components/landing/landing-header";
import { MarginNote } from "@/components/landing/margin-note";
import homeStyles from "@/components/landing/home.module.css";
import { ButtonLink } from "@/components/ui/button";
import { TemplateMarketplace } from "@/components/templates/template-marketplace";
import { getMarketplace } from "@/lib/template-marketplace/store";
import styles from "./templates.module.css";

export const metadata: Metadata = { title: "Architecture templates" };
export const revalidate = 300;

async function MarketplaceResults() {
  return <TemplateMarketplace templates={await getMarketplace()} />;
}

export default function TemplatesPage() {
  return <div className={homeStyles.home}>
    <a href="#main" className="skip-link">Skip to content</a>
    <LandingHeader />
    <main id="main" className={styles.page}>
      <header className={`${styles.hero} ${homeStyles.pageHeading}`}>
        <MarginNote>Reuse</MarginNote>
        <div><h1>System design templates</h1><p>Browse editable SaaS and system design patterns. Each sourced template links to the references that informed it.</p></div>
        <ButtonLink href="/#design" variant="secondary">Design from a prompt <ArrowRight size={16} /></ButtonLink>
      </header>
      <Suspense fallback={<p className={styles.empty} role="status">Loading templates…</p>}>
        <MarketplaceResults />
      </Suspense>
    </main>
  </div>;
}
