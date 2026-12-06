"use client";

import { useState } from "react";
import { Link2, X } from "lucide-react";
import { patternCards, getPattern } from "@/lib/system-design/catalog";
import { matchesPattern, type DesignPattern } from "@/lib/system-design/model";
import styles from "./editor.module.css";
import patternStyles from "../system-design/system-design.module.css";

export function PatternInsertPanel({ onInsert, onClose }: { onInsert: (pattern: DesignPattern) => string | undefined; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const selected = getPattern(selectedId);
  const matches = patternCards.filter(({ searchText }) => matchesPattern(searchText, query));
  const names = new Map(selected?.nodes.map(([id, , name]) => [id, name]));
  return <aside className={styles.sidePanel} aria-label="Add a system design pattern">
    <div className={styles.panelHead}><strong>System design patterns</strong><button type="button" className={styles.close} onClick={onClose} aria-label="Close patterns"><X size={16} /></button></div>
    <div className={styles.sidePanelBody}>
      <label className={styles.field}><span>Find a pattern</span><input type="search" autoFocus placeholder="Search by problem, name or component" value={query} onChange={(event) => { setQuery(event.target.value); setSelectedId(""); setError(""); }} /></label>
      {selected ? <div className={patternStyles.insertPreview}>
        <button className={styles.topButton} onClick={() => { setSelectedId(""); setError(""); }}>Back to results</button>
        <h3>{selected.name}</h3><p>{selected.summary}</p>
        <h4>Connections this adds</h4>
        <ul>{[...new Set(selected.flows.flatMap((flow) => flow.steps.map(([from, to]) => `${names.get(from)} → ${names.get(to)}`)))].map((item) => <li key={item}>{item}</li>)}</ul>
        <p>The pattern is placed beside your existing work. Connect it where it fits.</p>
        {error && <p role="alert">{error}</p>}
        <button type="button" className={styles.topButton} onClick={() => setError(onInsert(selected) ?? "")}>Add to canvas</button>
      </div> : <div className={patternStyles.insertPreview}>
        <small>{matches.length} {matches.length === 1 ? "pattern" : "patterns"}</small>
        {matches.map((entry) => <button className={styles.topButton} key={entry.id} type="button" onClick={() => setSelectedId(entry.id)}><Link2 size={14} aria-hidden="true" />{entry.name}</button>)}
        {!matches.length && <p>Try a shorter search or a component name.</p>}
      </div>}
    </div>
  </aside>;
}
