import type { Metadata } from "next";
import { ArchitectureSandbox } from "@/components/landing/architecture-sandbox";
import { LandingHeader } from "@/components/landing/landing-header";
import { MarginNote } from "@/components/landing/margin-note";
import styles from "@/components/landing/home.module.css";

export const metadata: Metadata = { title: "Architecture sandbox" };

export default function SandboxPage() {
  return <div className={styles.home}>
    <a href="#main" className="skip-link">Skip to content</a>
    <LandingHeader />
    <main id="main" className={styles.pageHeading}><MarginNote>Simulate</MarginNote><ArchitectureSandbox /></main>
  </div>;
}
