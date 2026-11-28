"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import styles from "./editor.module.css";

type CanvasMenu = { label: string; content: ReactNode };

export function CanvasMenus({ menus }: { menus: CanvasMenu[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const activeTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(null);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  return <nav ref={root} className={styles.canvasMenus} aria-label="Canvas menus"
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null); }}
    onKeyDown={(event) => {
      if (event.key !== "Escape" || !open) return;
      event.stopPropagation();
      event.preventDefault();
      activeTrigger.current?.focus();
      setOpen(null);
    }}>
    {menus.map(({ label, content }, index) => {
      const expanded = label === open;
      const menuId = `${id}-${index}`;
      return <div className={styles.canvasMenu} key={label}>
        <button ref={expanded ? activeTrigger : undefined} className={styles.menuTrigger} aria-expanded={expanded} aria-controls={expanded ? menuId : undefined}
          onClick={() => setOpen(expanded ? null : label)}>
          {label} <ChevronDown size={12} aria-hidden="true" />
        </button>
        {expanded && <div id={menuId} className={styles.menuItems} role="group" aria-label={`${label} actions`} onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("button, a")) {
            activeTrigger.current?.focus();
            setOpen(null);
          }
        }}>{content}</div>}
      </div>;
    })}
  </nav>;
}
