"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import styles from "./ui.module.css";

export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const sync = () => setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    const frame = requestAnimationFrame(sync);
    window.addEventListener("buildrax-theme-change", sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("buildrax-theme-change", sync);
    };
  }, []);

  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("buildrax-theme", next); } catch { /* Apply the theme for this page. */ }
    document.documentElement.dataset.theme = next;
    window.dispatchEvent(new Event("buildrax-theme-change"));
  }

  return <button className={styles.iconButton} onClick={toggle} aria-label={`Use ${theme === "light" ? "dark" : "light"} theme`} title={`Use ${theme === "light" ? "dark" : "light"} theme`}>{theme === "light" ? <Moon size={17} /> : <Sun size={17} />}</button>;
}
