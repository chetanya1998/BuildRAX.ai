import type { Metadata } from "next";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PatternWalkthrough } from "@/components/system-design/pattern-walkthrough";
import { ArchitectureBreakdown } from "@/components/system-design/architecture-breakdown";
import { MarginNote } from "@/components/landing/margin-note";
import homeStyles from "@/components/landing/home.module.css";
import styles from "@/components/system-design/system-design.module.css";
import { TemplateLaunchButton } from "@/components/templates/template-launch-button";
import { CloneReferenceButton } from "@/components/templates/clone-reference-button";
import { patternNotes, patternTemplate } from "@/lib/system-design/artifact";
import { getPattern, patterns } from "@/lib/system-design/catalog";
import { categoryLabel } from "@/lib/system-design/model";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() { return patterns.map(({ id }) => ({ slug: id })); }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pattern = getPattern((await params).slug);
  return pattern ? { title: `${pattern.name} pattern`, description: pattern.summary } : {};
}

export default async function PatternPage({ params }: Props) {
  const pattern = getPattern((await params).slug);
  if (!pattern) notFound();
  const template = patternTemplate(pattern);
  const document = patternNotes(pattern);
  const related = patterns.filter(({ category, id }) => category === pattern.category && id !== pattern.id).slice(0, 3);
  return <main id="main" className={styles.page}>
    <header className={`${styles.detailHeader} ${homeStyles.pageHeading}`}>
      <MarginNote>Inspect</MarginNote>
      <Link href="/system-design" className={styles.textAction}><ArrowLeft size={16} aria-hidden="true" /> All patterns</Link>
      <div className={styles.detailHeading}>
        <div><p className={styles.category}>{categoryLabel(pattern.category)} / {pattern.level}</p><h1>{pattern.name}</h1><p>{pattern.summary}</p></div>
        <div className={styles.detailActions}><TemplateLaunchButton template={template} document={document} label="Open on canvas" preview /><CloneReferenceButton referenceId={template.id} /></div>
      </div>
    </header>
    <ArchitectureBreakdown template={template} document={document} />
    <div className={styles.detailLayout}>
      <PatternWalkthrough flows={pattern.flows} nodes={pattern.nodes} />
      <aside className={styles.notes} aria-label="Pattern guidance and references">
        <h2>When it helps</h2><p>{pattern.question}</p>
        <h2>What to watch for</h2><p>{pattern.tradeoff}</p>
        <h2>References</h2>
        <ul><li><a href={pattern.source[1]}>{pattern.source[0]} <ArrowUpRight size={14} aria-hidden="true" /></a></li>
          {pattern.discussion && <li><a href={pattern.discussion[1]}>{pattern.discussion[0]} <ArrowUpRight size={14} aria-hidden="true" /></a></li>}</ul>
        <p className={styles.version}>Pattern version {pattern.version}</p>
      </aside>
    </div>
    <section className={styles.related} aria-labelledby="related-heading">
      <h2 id="related-heading">Related patterns</h2>
      <ul>{related.map(({ name, id }) => <li key={id}><Link href={`/system-design/${id}`}>{name} <ArrowUpRight size={15} aria-hidden="true" /></Link></li>)}</ul>
    </section>
  </main>;
}
