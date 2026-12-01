import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { featuredPatterns } from "@/lib/system-design/catalog";
import styles from "./system-design.module.css";

export function FeaturedPatterns() {
  return <section className={`${styles.featured} ${styles.homeFeatured}`} aria-labelledby="featured-patterns-heading">
    <div className={styles.sectionHeading}>
      <div><h2 id="featured-patterns-heading">System design patterns</h2>
        <p>See how common systems work, then reuse the parts you need on your canvas.</p></div>
      <Link href="/system-design" className={styles.textAction}>Browse all patterns <ArrowRight size={17} aria-hidden="true" /></Link>
    </div>
    <div className={styles.featuredGrid}>
      {featuredPatterns.map((pattern) => <Link href={`/system-design/${pattern.id}`} key={pattern.id} className={styles.featureCard}>
        <span className={styles.miniFlow} aria-hidden="true">{pattern.nodes.slice(0, 3).map(([id, , name], i) => <span key={id}>{i > 0 && <ArrowRight size={12} />}<span>{name}</span></span>)}</span>
        <div><h3>{pattern.question}</h3><p>{pattern.name}</p></div><ArrowUpRight size={19} aria-hidden="true" />
      </Link>)}
    </div>
  </section>;
}
