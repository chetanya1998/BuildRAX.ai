import type { Metadata } from "next";
import { InfoPage } from "@/components/marketing/info-page";

export const metadata: Metadata = { title: "How it works" };

export default function HowItWorksPage() { return <InfoPage page="how-it-works" />; }
