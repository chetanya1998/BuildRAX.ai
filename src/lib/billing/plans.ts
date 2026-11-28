export const plans = {
  free: { id: "free", name: "Free", price: "$0", monthlyGenerations: 10 },
  pro: { id: "pro", name: "Pro", price: process.env.NEXT_PUBLIC_PRO_MONTHLY_PRICE || "$19", monthlyGenerations: 100 },
} as const;
