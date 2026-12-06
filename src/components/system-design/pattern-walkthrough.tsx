"use client";

import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { PlaybackSpeed } from "@/components/ui/playback-speed";
import { captureProductEvent } from "@/lib/analytics/product";
import type { PatternFlow, PatternNode } from "@/lib/system-design/model";
import styles from "./system-design.module.css";

type Props = { flows: readonly [PatternFlow, PatternFlow]; nodes: readonly PatternNode[] };

export function PatternWalkthrough({ flows, nodes }: Props) {
  const [scenario, setScenario] = useState(0);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const flow = flows[scenario];
  const finished = index >= flow.steps.length;
  const step = flow.steps[Math.min(index, flow.steps.length - 1)];
  const [source, target, , action, output] = step;
  const name = (id: string) => nodes.find(([key]) => key === id)?.[2] ?? id;

  function seek(next: number) {
    if (next === flow.steps.length && !finished) captureProductEvent("pattern_preview_completed");
    setIndex(next);
    if (next === flow.steps.length) setPlaying(false);
  }

  useEffect(() => {
    if (!playing || finished) return;
    const duration = Math.max(3300, (action + " " + output).split(/\s+/).length * 250);
    const timer = window.setTimeout(() => {
      const next = index + 1;
      if (next === flow.steps.length) {
        captureProductEvent("pattern_preview_completed");
        setPlaying(false);
      }
      setIndex(next);
    }, duration / speed);
    return () => window.clearTimeout(timer);
  }, [playing, finished, index, flow.steps.length, action, output, speed]);

  useEffect(() => {
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);

  return <section className={styles.walkthrough} aria-labelledby="walkthrough-heading">
    <div className={styles.walkHeader}>
      <div><h2 id="walkthrough-heading">Follow the data</h2><p>Illustrative inputs and outputs</p></div>
      <div className={styles.scenarioButtons} aria-label="Select a walkthrough">
        {["Normal flow", "When something goes wrong"].map((label, slot) => <button type="button" key={label} aria-pressed={scenario === slot} onClick={() => { setScenario(slot); setIndex(0); setPlaying(false); }}>{label}</button>)}
      </div>
    </div>
    <div className={styles.walkBody}>
      <div className={styles.track} data-playing={playing} style={{ "--pulse-duration": `${1.8 / speed}s` } as CSSProperties} aria-hidden="true"><strong>{name(source)}</strong><span><i /><ArrowRight size={18} /></span><strong>{name(target)}</strong></div>
      <div aria-live={playing ? "off" : "polite"} className={styles.stepText}>
        <span>{finished ? "Walkthrough complete" : `Step ${index + 1} of ${flow.steps.length}`}</span>
        <h3>{finished ? "Expected result" : action}</h3>
        {!finished && <p><strong>This step returns</strong> {output}</p>}
        {finished && <p>{flow.result}</p>}
      </div>
      <details className={styles.transcript}><summary>Read all steps</summary><p><strong>Example input</strong> {flow.input}</p><ol>{flow.steps.map(([from, to, , label, result], slot) => <li key={slot}><strong>{name(from)} → {name(to)}</strong><p>{label} {result}</p></li>)}</ol><p><strong>Expected result</strong> {flow.result}</p></details>
    </div>
    <div className={styles.playback}>
      <button type="button" onClick={() => { setPlaying(false); seek(Math.max(0, index - 1)); }} disabled={index === 0} aria-label="Previous step"><ChevronLeft size={19} /></button>
      <button type="button" onClick={() => { if (finished) { setIndex(0); setPlaying(true); } else setPlaying(!playing); }}>{finished ? <RotateCcw size={17} /> : playing ? <Pause size={17} /> : <Play size={17} />}{finished ? "Replay" : playing ? "Pause" : "Play flow"}</button>
      <button type="button" onClick={() => { setPlaying(false); seek(Math.min(flow.steps.length, index + 1)); }} disabled={finished} aria-label="Next step"><ChevronRight size={19} /></button>
      <PlaybackSpeed speed={speed} onChange={setSpeed} />
      <span title={flow.title}>{flow.title}</span>
    </div>
  </section>;
}
