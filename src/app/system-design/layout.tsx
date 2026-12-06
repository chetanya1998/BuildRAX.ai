import type { ReactNode } from "react";
import { LandingHeader } from "@/components/landing/landing-header";
import homeStyles from "@/components/landing/home.module.css";

export default function SystemDesignLayout({ children }: { children: ReactNode }) {
  return <div className={homeStyles.home}>
    <a href="#main" className="skip-link">Skip to content</a>
    <LandingHeader />
    {children}
  </div>;
}
