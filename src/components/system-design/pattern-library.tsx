"use client";

import { ArrowUpRight, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { catalogByType } from "@/lib/domain/catalog";
import type { PatternCardInfo } from "@/lib/system-design/catalog";
import { categories, matchesPattern, type PatternCategory } from "@/lib/system-design/model";
import styles from "./system-design.module.css";

export function PatternLibrary({ entries }: { entries: PatternCardInfo[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<PatternCategory | "">("");
  const [component, setComponent] = useState("");
  const [level, setLevel] = useState("");
  const components = [...new Set(entries.flatMap((entry) => entry.components))]
    .map((id) => [id, catalogByType.get(id)!.name] as const)
    .sort((a, b) => a[1].localeCompare(b[1]));
  const filtered = entries.filter((entry) => (!category || entry.category === category)
    && (!component || entry.components.includes(component)) && (!level || entry.level === level) && matchesPattern(entry.searchText, query));

  function reset() {
    setQuery("");
    setCategory("");
    setComponent("");
    setLevel("");
  }

  return <section id="browse-patterns" aria-labelledby="browse-heading" className={styles.browse}>
    <div className={styles.sectionHeading}><h2 id="browse-heading">Browse patterns</h2><span aria-live="polite">{filtered.length} {filtered.length === 1 ? "pattern" : "patterns"}</span></div>
    <div className={styles.browseLayout}>
      <aside className={styles.filters} aria-label="Pattern filters">
        <label><span>Search by problem or name</span><span className={styles.searchBox}><Search size={17} aria-hidden="true" /><input type="search" value={query} placeholder="Stop duplicate charges" onChange={(event) => setQuery(event.target.value)} /></span></label>
        <label><span>Component</span><select value={component} onChange={(event) => setComponent(event.target.value)}><option value="">All components</option>{components.map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label>
        <label><span>Difficulty</span><select value={level} onChange={(event) => setLevel(event.target.value)}><option value="">All levels</option><option>Foundational</option><option>Advanced</option></select></label>
        <div className={styles.categoryButtons} aria-label="Categories">
          <button type="button" aria-pressed={category === ""} onClick={() => setCategory("")}>All categories</button>
          {categories.map(([id, name]) => <button type="button" key={id} aria-pressed={category === id} onClick={() => setCategory(id)}>{name}</button>)}
        </div>
      </aside>
      <div className={styles.results}>
        {filtered.length ? categories.map(([id, name]) => {
          const items = filtered.filter(({ category }) => category === id);
          return items.length ? <section key={id} aria-labelledby={`category-${id}`}><h3 id={`category-${id}`}>{name}</h3>
            <ul>{items.map((entry) => <li key={entry.id}><Link href={`/system-design/${entry.id}`} prefetch={false}>
              <div><h4>{entry.name}</h4><p>{entry.summary}</p></div><span className={styles.resultMeta}>{entry.level}<ArrowUpRight size={19} aria-hidden="true" /></span>
            </Link></li>)}</ul></section> : null;
        }) : <div className={styles.empty}><h3>No patterns match</h3><p>Try a shorter phrase or clear the filters.</p><button type="button" className={styles.textAction} onClick={reset}>Clear filters</button></div>}
      </div>
    </div>
  </section>;
}
