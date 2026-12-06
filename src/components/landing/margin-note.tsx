import styles from "./home.module.css";

export function MarginNote({ children }: { children: string }) {
  return <span className={styles.marginNote} aria-hidden="true">{children}</span>;
}
