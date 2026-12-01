import type { Metadata } from "next";
import Link from "next/link";
import { MarginNote } from "@/components/landing/margin-note";
import homeStyles from "@/components/landing/home.module.css";
import { PatternLibrary } from "@/components/system-design/pattern-library";
import { RecentDiscussions } from "@/components/system-design/recent-discussions";
import { patternCards } from "@/lib/system-design/catalog";
import styles from "@/components/system-design/system-design.module.css";

export const metadata: Metadata = { title: "System design patterns", description: "Browse editable architecture patterns and see how data moves, one step at a time." };

export default function SystemDesignPage() {
  return <main id="main" className={styles.page}>
    <header className={`${styles.hero} ${homeStyles.pageHeading}`}>
      <MarginNote>Patterns</MarginNote>
      <h1>System design patterns</h1>
      <p>Find a solution to a problem you recognize. See how it works, what can go wrong, and how to use it on your canvas.</p>
      <nav aria-label="Explore system design" className={styles.heroLinks}>
        <a href="#browse-patterns" className={styles.textAction}>Browse {patternCards.length} patterns</a>
        <Link href="/templates">Templates</Link><Link href="/case-studies">Product case studies</Link>
      </nav>
    </header>
    <PatternLibrary entries={patternCards} />
    <RecentDiscussions />
  </main>;
}
