"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import styles from "./guest-credits.module.css";

type Balance = { remaining:number; limit:number; resetsAt:number };

export function useGuestCredits(enabled: boolean) {
  const [credits,setCredits] = useState<Balance>();
  useEffect(()=>{
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    async function refresh() {
      clearTimeout(timer);
      controller?.abort();
      const {signal} = controller = new AbortController();
      try {
        const response = await fetch("/api/v1/guest-generation", {cache:"no-store",signal});
        const data = response.ok ? await response.json() : null;
        if (signal.aborted) return;
        if (!Number.isInteger(data?.remaining) || !Number.isFinite(data.resetsAt)) {
          setCredits(undefined);
          return;
        }
        setCredits(data);
        timer = setTimeout(refresh, Math.max(5000,data.resetsAt-Date.now()+1000));
      } catch { if (!signal.aborted) setCredits(undefined); }
    }
    void refresh();
    window.addEventListener("focus",refresh);
    return ()=>{ controller?.abort(); clearTimeout(timer); window.removeEventListener("focus",refresh); };
  },[enabled]);
  return enabled ? credits : undefined;
}

export function CanvasGuestCredits() {
  const credits = useGuestCredits(process.env.NODE_ENV === "production");
  if (!credits) return null;
  return <span className={styles.balance} title="Shared by this browser and network. Resets at midnight UTC." aria-live="polite">
    <Sparkles size={14} aria-hidden="true"/>{credits.remaining}/{credits.limit} free AI credits
  </span>;
}
