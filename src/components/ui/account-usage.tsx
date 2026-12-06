"use client";

import { useEffect, useState } from "react";
import type { AccountUsage as Balance } from "@/lib/billing/plans";

export type UsageState = { usage?: Balance; liveAI?: boolean; guest?: boolean; unavailable?: boolean };

export function useAccountUsage(enabled: boolean) {
  const [balance, setBalance] = useState<UsageState>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void fetch("/api/v1/usage", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (controller.signal.aborted) return;
      if (response.ok) {
        const next = await response.json();
        if (!controller.signal.aborted) setBalance(next);
      } else setBalance(response.status === 401 ? { guest: true } : { unavailable: true });
    }).catch(() => { if (!controller.signal.aborted) setBalance({ unavailable: true }); });
    return () => controller.abort();
  }, [enabled, attempt]);
  return { balance, refresh: () => setAttempt((number) => number + 1) };
}

export function AccountUsageSummary() {
  const { balance } = useAccountUsage(true);
  const usage = balance?.usage;
  if (!usage) return balance?.unavailable ? <p className="usage-summary" role="status">Credit balance temporarily unavailable</p> : null;
  return <p className="usage-summary" aria-live="polite"><strong>{usage.creditsRemaining.toLocaleString()} of {usage.creditLimit.toLocaleString()} AI credits left</strong><span>{usage.projectLimit === null ? `${usage.projectsUsed} saved workspaces` : `${usage.projectsUsed} of ${usage.projectLimit} saved workspaces`}</span></p>;
}
