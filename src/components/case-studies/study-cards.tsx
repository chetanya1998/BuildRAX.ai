import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { caseStudies, featuredCaseStudies } from "@/lib/case-studies/catalog";
import { caseStudyComponentNames, type CaseStudy } from "@/lib/case-studies/model";
import styles from "./case-studies.module.css";

export function StudyPreview({ study }: { study: CaseStudy }) {
  const names = caseStudyComponentNames(study);
  const [feature, , , handoffs] = study.features[0];
  const [first, second] = handoffs;
  const path = [first[0], first[1], ...(second?.[0] === first[1] ? [second[1]] : [])];
  return <figure className={styles.flow}>
    <figcaption>{feature}</figcaption>
    <ol>
      {path.map((node, index) => <li key={node}>
        {index > 0 && <ArrowRight size={14} aria-hidden="true" />}
        <span>{names.get(node)}</span>
      </li>)}
    </ol>
  </figure>;
}

export function StudyCard({ study, preview = false }: { study: CaseStudy; preview?: boolean }) {
  return <article className={styles.card}>
    <Link href={`/case-studies/${study.id}`}>
      <div className={styles.cardTitle}><h3>{study.name}</h3><ArrowUpRight size={19} aria-hidden="true" /></div>
      <p>{study.summary}</p>
      {preview && <StudyPreview study={study} />}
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
      {featuredCaseStudies.map((study) => <StudyCard key={study.id} study={study} preview />)}
    </div>
  </section>;
}
