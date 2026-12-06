export const plans = {
  free: { id: "free", name: "Free", price: "$0", projectLimit: 3, monthlyCredits: 100 },
  pro: { id: "pro", name: "Pro", price: process.env.NEXT_PUBLIC_PRO_MONTHLY_PRICE || "$19", projectLimit: null, monthlyCredits: 1000 },
} as const;

export type AccountUsage = { plan: keyof typeof plans; projectLimit: number | null; projectsUsed: number; creditLimit: number; creditsRemaining: number; resetsAt: string };
export type PlanPolicy = { id: keyof typeof plans; name: string; price: string; projectLimit: number | null; monthlyCredits: number };
