import type { Metadata } from "next";
import { InfoPage } from "@/components/marketing/info-page";

export const metadata: Metadata = { title: "Security" };

export default function SecurityPage() { return <InfoPage page="security" />; }
