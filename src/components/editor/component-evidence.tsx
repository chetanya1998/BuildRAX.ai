import { ArrowUpRight } from "lucide-react";
import type { ArchitectureNode } from "@/lib/domain/schema";
import { componentEvidence } from "@/lib/reference-design/architecture";
import { documented } from "@/lib/reference-design/implementations";
import styles from "./editor.module.css";

export function ComponentEvidence({ node, product = false }: { node: ArchitectureNode; product?: boolean }) {
  const evidence = componentEvidence(node);
  if (!evidence) return null;
  return <div className={styles.componentEvidence}>
    <strong>{node.metadata.repositoryPath ? (evidence.basis === documented ? "Source evidence" : "Inferred dependency") : product && evidence.basis !== documented ? "Modeled role" : evidence.basis}</strong>
    {(!product || evidence.basis === documented || !evidence.source) && <p>{evidence.explanation}</p>}
    {evidence.source && (!product || evidence.basis === documented) && <a href={evidence.source} target="_blank" rel="noreferrer">Read source <ArrowUpRight size={14} aria-hidden="true" /></a>}
  </div>;
}
