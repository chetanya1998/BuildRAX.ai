import type { Metadata } from "next";
import { ArrowLeft, ArrowUpRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchitectureBreakdown } from "@/components/system-design/architecture-breakdown";
import { StudyPreview } from "@/components/case-studies/study-preview";
import styles from "@/components/case-studies/case-studies.module.css";
import { MarginNote } from "@/components/landing/margin-note";
import homeStyles from "@/components/landing/home.module.css";
import { TemplateLaunchButton } from "@/components/templates/template-launch-button";
import { CloneReferenceButton } from "@/components/templates/clone-reference-button";
import { caseStudies } from "@/lib/case-studies/catalog";
import { caseDesignHighlights } from "@/lib/case-studies/design-highlights";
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
  const document = caseStudyNotes(study);
  const names = caseStudyComponentNames(study);
  return <main id="main" className={styles.page}>
    <header className={`${styles.detailHero} ${homeStyles.pageHeading}`}>
      <MarginNote>Trace</MarginNote>
      <Link className={styles.textLink} href="/case-studies"><ArrowLeft size={16} aria-hidden="true" /> All case studies</Link>
      <div className={styles.detailHeading}>
        <div>
          <h1>{study.name} architecture</h1>
          <p>{study.summary}</p>
        </div>
        <div className={styles.detailActions}>
          <TemplateLaunchButton template={overview} document={document} label="Open architecture" />
          <TemplateLaunchButton template={overview} document={document} label="Play walkthrough" preview variant="secondary" />
          <CloneReferenceButton referenceId={overview.id} />
        </div>
      </div>
    </header>

    <nav className={styles.studyNavigation} aria-label="Case study sections">
      <a href="#high-level-heading">High-level design</a>
      <a href="#component-design-heading">Component design</a>
      <a href="#feature-flows">Features</a>
      <a href="#design-highlights">Design highlights</a>
      <a href="#study-sources">Sources</a>
    </nav>
    <nav className={styles.featureIndex} aria-labelledby="feature-index-heading">
      <h2 id="feature-index-heading">Jump to a feature</h2>
      <ul>{study.features.map(([name], index) => <li key={name}><a href={`#feature-${index + 1}`}>{name}</a></li>)}</ul>
    </nav>
    <ArchitectureBreakdown template={overview} document={document} />

    <section className={styles.highlights} aria-labelledby="design-highlights">
      <div className={styles.sectionHeading}><div><h2 id="design-highlights">Design highlights</h2><p>How the design works and which ideas you can reuse.</p></div></div>
      <ul className={styles.highlightList}>{caseDesignHighlights(study).map(({ title, mechanism, takeaway, source, inferred }) => <li key={title}>
        <p className={styles.highlightBasis}>{inferred ? "Reference design" : "Publicly documented"}</p>
        <h3>{title}</h3>
        <p>{mechanism}</p>
        <p><strong>Apply it</strong> {takeaway}</p>
        {source && <a href={source[1]}>{source[0]} <ArrowUpRight size={13} aria-hidden="true" /></a>}
      </li>)}</ul>
    </section>

    <div className={styles.overview}>
      <section aria-labelledby="study-scope">
        <h2 id="study-scope">Architecture scope</h2>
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
        {study.features.map((feature, featureIndex) => {
          const [name, explanation, result, handoffs] = feature;
          const template = buildCaseStudyTemplate(study, feature);
          const document = caseStudyNotes(study, feature);
          return <article className={styles.feature} key={name} aria-labelledby={`feature-${featureIndex + 1}`}>
            <div className={styles.featureContext}>
              <h3 id={`feature-${featureIndex + 1}`} tabIndex={-1}>{name}</h3>
              <p>{explanation}</p>
              <div className={styles.featureActions}>
                <TemplateLaunchButton template={template} document={document} label="Open feature canvas" />
                <TemplateLaunchButton template={template} document={document} label="Open feature components" view="components" />
                <CloneReferenceButton referenceId={template.id} />
              </div>
            </div>
            <div>
              <StudyPreview study={study} feature={feature} />
              <ol className={styles.handoffs} aria-label="Step-by-step handoffs">
                {handoffs.map(([from, to, , action, direction], index) => <li key={index}>
                  <span className={styles.handoffNumber} aria-hidden="true">{index + 1}</span>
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
