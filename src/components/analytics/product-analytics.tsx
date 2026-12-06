"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { analyticsAvailable, analyticsConsent, analyticsPage, captureProductEvent, preferenceEvent, preferenceKey, setAnalyticsConsent } from "@/lib/analytics/product";

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => { if (!event.key || event.key === preferenceKey) callback(); };
  window.addEventListener("storage", onStorage);
  window.addEventListener(preferenceEvent, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(preferenceEvent, callback);
  };
}

function useAnalyticsConsent() {
  return useSyncExternalStore(subscribe, analyticsConsent, () => false);
}

export function AnalyticsPreference() {
  const enabled = useAnalyticsConsent();
  if (!analyticsAvailable) return null;
  return <label><input type="checkbox" checked={enabled} onChange={(event) => setAnalyticsConsent(event.target.checked)} /> Share anonymous usage analytics</label>;
}

export function ProductAnalytics() {
  const pathname = usePathname();
  const consent = useAnalyticsConsent();
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const page = analyticsPage(pathname);
    if (!consent || !page) { previous.current = null; return; }
    if (previous.current === pathname) return;
    previous.current = pathname;
    captureProductEvent("page_viewed", page);
  }, [pathname, consent]);
  return null;
}
