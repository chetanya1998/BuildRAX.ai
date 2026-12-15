import { Send, Sparkles, X } from "lucide-react";
import Link from "next/link";
import type { UsageState } from "@/components/ui/account-usage";
import { ArchitectureActivity } from "@/components/ui/architecture-activity";
import styles from "./editor.module.css";

export type ChatTurn = { prompt: string; reply?: string; failed?: boolean };

export function CanvasAI({ turns, command, onCommand, onSubmit, onClose, busy, balance }: {
  turns: ChatTurn[];
  command: string;
  onCommand: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
  busy: boolean;
  balance?: UsageState;
}) {
  const usage = balance?.usage;
  const blocked = balance?.liveAI && usage?.creditsRemaining === 0;
  return <aside className={`${styles.sidePanel} ${styles.canvasChat}`} aria-label="Canvas AI chat">
    <header className={styles.panelHead}>
      <div><strong>Canvas AI</strong><span>Ask about the design or propose a change</span></div>
      <button type="button" className={styles.close} aria-label="Collapse AI change input" onClick={onClose}><X size={16} /></button>
    </header>
    <div className={styles.chatCredit}>
      {usage ? <><strong>{usage.creditsRemaining.toLocaleString()} / {usage.creditLimit.toLocaleString()} credits left</strong><span>One credit per live AI request</span></>
        : balance?.guest ? <Link href={`/sign-in?next=${encodeURIComponent(window.location.pathname)}`}>Sign in to use AI credits</Link>
        : balance?.unavailable ? <span>Credit balance temporarily unavailable</span> : <span>Checking credit balance…</span>}
    </div>
    <div className={styles.chatTranscript} role="log" aria-label="Canvas conversation">
      {!turns.length && <div className={styles.chatEmpty}><Sparkles size={21} aria-hidden="true" /><p>Ask why a component is here, or describe what you’d like to change.</p></div>}
      {turns.map(({ prompt, reply, failed }, index) => <div className={styles.chatTurn} key={index}>
        <p data-speaker="user"><span className="sr-only">You </span>{prompt}</p>
        {reply !== undefined ? <p data-speaker="assistant" data-failed={failed}>{reply}</p> : busy && <div className={styles.chatActivity}>
          <ArchitectureActivity kind="proposal" message="Preparing a canvas change…" />
        </div>}
      </div>)}
    </div>
    <form className={styles.chatComposer} onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <textarea value={command} maxLength={1000} rows={3} onChange={(event) => onCommand(event.target.value)} aria-label="AI architecture change" placeholder="Add a cache for repeat queries…" />
      <button type="submit" disabled={busy || !!blocked || command.trim().length < 4} aria-label="Preview AI change"><Send size={15} /> Send</button>
    </form>
  </aside>;
}
