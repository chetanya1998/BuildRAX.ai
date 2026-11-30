"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { PatternDiscussion } from "@/lib/system-design/discovery";
import styles from "./system-design.module.css";

const seed: PatternDiscussion[] = [
  { patternId: "separate-compute-storage", title: "GitHub’s new Git storage architecture", url: "https://news.ycombinator.com/item?id=50397099", publishedAt: "2026-11-06T19:24:21.000Z", platform: "Hacker News", points: 245, comments: 73 },
  { patternId: "preview-database-branches", title: "Database branches for CI and preview environments", url: "https://news.ycombinator.com/item?id=50506940", publishedAt: "2026-11-15T13:50:51.000Z", platform: "Hacker News", points: 46, comments: 17 },
];

export function RecentDiscussions() {
  const [discussions, setDiscussions] = useState<PatternDiscussion[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const fallback = () => seed.filter((item) => Date.now() - Date.parse(item.publishedAt) < 30 * 86_400_000);
    void fetch("/api/v1/pattern-discussions", { signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<{ discussions: PatternDiscussion[] }> : null)
      .then((body) => {
        if (!controller.signal.aborted) setDiscussions(body?.discussions.length ? body.discussions : fallback());
      }).catch(() => { if (!controller.signal.aborted) setDiscussions(fallback()); });
    return () => controller.abort();
  }, []);
  if (!discussions.length) return null;
  return <section className={styles.recent} aria-labelledby="recent-heading">
    <div className={styles.sectionHeading}><div><h2 id="recent-heading">Discussed recently</h2><p>Developer discussions connected to patterns you can open.</p></div></div>
    <ul>{discussions.map((item) => <li key={item.patternId}>
      <Link href={`/system-design/${item.patternId}`} prefetch={false}>{item.title}</Link>
      <span>{item.platform} · {item.publishedAt.slice(0, 10)}</span>
      <a href={item.url}>Read discussion <ArrowUpRight size={14} aria-hidden="true" /></a>
    </li>)}</ul>
  </section>;
}
