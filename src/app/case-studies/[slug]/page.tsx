import type { Metadata } from "next";
import { ArrowLeft, ArrowUpRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StudyPreview } from "@/components/case-studies/study-cards";
import styles from "@/components/case-studies/case-studies.module.css";
import { TemplateLaunchButton } from "@/components/templates/template-launch-button";
import { caseStudies } from "@/lib/case-studies/catalog";
import { buildCaseStudyTemplate, caseStudyComponentNames, caseStudyNotes, caseStudyScope } from "@/lib/case-studies/model";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return caseStudies.map(({ id }) => ({ slug: id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const study = caseStudies.find(({ id }) => id === slug);
  return study ? { title: study.name + " architecture", description: study.summary } : {};
}

export default async function CaseStudyPage({ params }: Props) {
  const { slug } = await params;
  const study = caseStudies.find(({ id }) => id === slug);
  if (!study) notFound();

  const overview = buildCaseStudyTemplate(study);
  const names = caseStudyComponentNames(study);
  return <main id="main" className={styles.page}>
    <header className={styles.detailHero}>
      <Link className={styles.textLink} href="/case-studies"><ArrowLeft size={16} aria-hidden="true" /> All case studies</Link>
      <div className={styles.detailHeading}>
        <div>
          <h1>{study.name} architecture</h1>
          <p>{study.summary}</p>
        </div>
        <div className={styles.detailActions}>
          <TemplateLaunchButton template={overview} document={caseStudyNotes(study)} label="Open full architecture" />
          <TemplateLaunchButton template={overview} document={caseStudyNotes(study)} label="Play walkthrough" preview />
        </div>
      </div>
    </header>

    <div className={styles.overview}>
      <section aria-labelledby="architecture-overview-heading">
        <h2 id="architecture-overview-heading">System overview</h2>
        <StudyPreview study={study} />
        <p className={styles.metrics}>{overview.diagram.nodes.length} components · {overview.diagram.connectors.length} connections · {study.features.length} feature flows</p>
        <p>{caseStudyScope}</p>
      </section>
      <aside aria-label="Design trade-off and sources">
        <h2>Design trade-off</h2>
        <p>{study.tradeoff}</p>
        <h2 id="study-sources">Public sources</h2>
        <p>{study.evidence}</p>
        <ul className={styles.sources}>
          {study.sources.map(([title, url]) => <li key={url}><a href={url}>{title}<ArrowUpRight size={13} aria-hidden="true" /></a></li>)}
        </ul>
      </aside>
    </div>

    <section className={styles.featureSection} aria-labelledby="feature-flows">
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="feature-flows">Feature by feature</h2>
          <p>Follow the handoffs here or open a focused canvas and use Play preview.</p>
        </div>
      </div>
      <div className={styles.featureList}>
        {study.features.map((feature) => {
          const [name, explanation, result, handoffs] = feature;
          return <article className={styles.feature} key={name} aria-label={name}>
            <div className={styles.featureContext}>
              <h3>{name}</h3>
              <p>{explanation}</p>
              <TemplateLaunchButton template={buildCaseStudyTemplate(study, feature)} document={caseStudyNotes(study, feature)} label="Open feature canvas" />
            </div>
            <div>
              <ol className={styles.handoffs} aria-label="Step-by-step handoffs">
                {handoffs.map(([from, to, , action, direction], index) => <li key={index}>
                  <div><strong>{names.get(from)} <span>{direction === "bidirectional" ? "↔" : "→"}</span> {names.get(to)}</strong><p>{action}</p></div>
                </li>)}
              </ol>
              <div className={styles.result}><strong>Result</strong><p>{result}</p></div>
            </div>
          </article>;
        })}
      </div>
    </section>
  </main>;
}
