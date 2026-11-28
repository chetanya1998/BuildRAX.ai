import type { Metadata } from "next";
import { StudyCard } from "@/components/case-studies/study-cards";
import styles from "@/components/case-studies/case-studies.module.css";
import { caseStudies, featuredCaseStudies } from "@/lib/case-studies/catalog";
import { studyCategories } from "@/lib/case-studies/model";

export const metadata: Metadata = {
  title: "Product architecture case studies",
  description: "Explore product case studies, feature walkthroughs, and editable reference architectures.",
};

export default function CaseStudiesPage() {
  const featured = new Set<string>(featuredCaseStudies.map((study) => study.id));
  return <main id="main" className={styles.page}>
    <header className={styles.hero}>
      <h1>Product architecture case studies</h1>
      <p>Explore {caseStudies.length} products, see how their key features work, and open any system or feature in an editable canvas.</p>
    </header>
    <nav className={styles.categoryNav} aria-label="Case study categories">
      {studyCategories.map((name, index) => <a href={"#category-" + index} key={name}>{name}</a>)}
    </nav>
    {studyCategories.map((name, index) => <section className={styles.category} id={"category-" + index} key={name} aria-labelledby={"category-title-" + index}>
      <h2 id={"category-title-" + index}>{name}</h2>
      <div className={styles.libraryGrid}>
        {caseStudies.filter((study) => study.category === name).map((study) => <StudyCard key={study.id} study={study} preview={featured.has(study.id)} />)}
      </div>
    </section>)}
  </main>;
}
