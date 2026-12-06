import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { caseStudies, featuredCaseStudies } from "@/lib/case-studies/catalog";
import type { CaseStudy } from "@/lib/case-studies/model";
import { StudyPreview } from "./study-preview";
import styles from "./case-studies.module.css";

export function StudyCard({ study }: { study: CaseStudy }) {
  return <article className={styles.card}>
    <Link href={`/case-studies/${study.id}`}>
      <div className={styles.cardTitle}><h3>{study.name}</h3><ArrowUpRight size={19} aria-hidden="true" /></div>
      <p>{study.summary}</p>
      <StudyPreview study={study} />
      <span className={styles.cardMeta}>{study.features.length} feature flows</span>
    </Link>
  </article>;
}

export function FeaturedCaseStudies() {
  return <section className={styles.featured} aria-labelledby="case-studies-heading">
    <div className={styles.sectionHeading}>
      <div>
        <h2 id="case-studies-heading">Product architecture case studies</h2>
        <p>See how familiar products work, from a user action to the services and data behind it.</p>
      </div>
      <Link className={styles.textLink} href="/case-studies">Browse all {caseStudies.length} case studies <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>
    <div className={styles.featuredGrid}>
      {featuredCaseStudies.map((study) => <StudyCard key={study.id} study={study} />)}
    </div>
  </section>;
}
