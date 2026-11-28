"use client";

import { FlowArrow, MagnifyingGlass } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { TemplateLaunchButton } from "./template-launch-button";
import type { MarketplaceTemplate } from "@/lib/template-marketplace/recipes";
import styles from "@/app/templates/templates.module.css";

type Sort = "recommended" | "newest" | "discussion";

export function TemplateMarketplace({ templates }: { templates: MarketplaceTemplate[] }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState<Sort>("recommended");

  useEffect(() => {
    const templateId = window.location.hash.slice(1);
    // The browser may try to scroll before a streamed template card exists.
    if (window.scrollY === 0 && templates.some((item) => item.id === templateId)) {
      document.getElementById(templateId)?.scrollIntoView({ behavior: "instant" });
    }
  }, [templates]);

  const categories = [...new Set(templates.map((item) => item.category))].sort();
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const entries = templates.filter((item) => {
    if (category === "SaaS" ? !item.saas && item.id !== "multi-tenant-saas" : category !== "All" && item.category !== category) return false;
    const details = [item.name, item.description, item.category, ...item.diagram.nodes.map((node) => node.name)].join(" ").toLowerCase();
    return terms.every((term) => details.includes(term));
  });
  const newer = (a: MarketplaceTemplate, b: MarketplaceTemplate) => (b.refreshedAt ?? "").localeCompare(a.refreshedAt ?? "");
  if (sort === "newest") entries.sort(newer);
  if (sort === "discussion") entries.sort((a, b) => (b.signalScore ?? 0) - (a.signalScore ?? 0) || newer(a, b));

  return <>
    <section className={styles.controls} aria-label="Browse templates">
      <div className={styles.controlsRow}>
        <label className={styles.marketSearch}><MagnifyingGlass size={18} aria-hidden="true" /><span className="sr-only">Search templates</span><input value={search} type="search" placeholder="Search by system, pattern, or component" onChange={(event) => setSearch(event.target.value)} /></label>
        <label className={styles.sort}><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value as Sort)}><option value="recommended">Recommended</option><option value="newest">Recently refreshed</option><option value="discussion">Most discussed</option></select></label>
      </div>
      <div className={styles.filters} role="group" aria-label="Template categories">{["All", "SaaS", ...categories].map((name) => <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}</div>
      <p className={styles.resultsCount} aria-live="polite">{entries.length} {entries.length === 1 ? "template" : "templates"}</p>
    </section>
    {entries.length ? <section className={styles.grid} aria-label="Architecture templates">
      {entries.map((item) => {
        const { nodes, connectors, assumptions } = item.diagram;
        const flow = connectors[item.saas ? 1 : 0] ?? connectors[0];
        const source = nodes.find((node) => node.id === flow?.source);
        const target = nodes.find((node) => node.id === flow?.target);
        return <article className={styles.card} id={item.id} key={item.id}>
          <div className={styles.cardTitle}><small>{item.category}{item.refreshedAt && <> <span aria-hidden="true">·</span> Updated <time dateTime={item.refreshedAt}>{item.refreshedAt.slice(0, 10)}</time></>}</small><h2>{item.name}</h2><p>{item.description}</p></div>
          {source && target && <div className={styles.flow} role="group" aria-label="Sample architecture flow">
            <div><span>{source.name}</span><FlowArrow size={19} aria-label="Connects to" /><span>{target.name}</span></div>
            {flow?.label && <small>{flow.label}</small>}
          </div>}
          <details className={styles.preview}>
            <summary aria-label={`View assumptions for ${item.name}`}>View assumptions</summary>
            {assumptions.length > 0 && <><strong>Assumptions</strong><ul>{assumptions.map((assumption) => <li key={assumption.id}>{assumption.text}</li>)}</ul></>}
          </details>
          {item.sources && <details className={styles.preview}>
            <summary>Sources and references</summary>
            <ul>{item.sources.map(({ title, url, discussionUrl }) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a>{discussionUrl && discussionUrl !== url && <> · <a href={discussionUrl} target="_blank" rel="noreferrer">HN discussion</a></>}</li>)}</ul>
          </details>}
          <div className={styles.cardBottom}><span>{nodes.length} components <span aria-hidden="true">/</span> {connectors.length} flows</span><TemplateLaunchButton template={item} /></div>
        </article>;
      })}
    </section> : <div className={styles.empty}><h2>No matching templates</h2><p>Try a broader search or browse all categories.</p><button onClick={() => { setSearch(""); setCategory("All"); }}>Clear filters</button></div>}
  </>;
}
