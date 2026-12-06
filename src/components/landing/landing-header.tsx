"use client";

import { ArrowRight, List, X } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Brand } from "@/components/ui/brand";
import { ButtonLink } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useHydrated } from "@/lib/ui/use-hydrated";
import styles from "./landing.module.css";

const navigation = [
  ["Home", "/"],
  ["How it works", "/how-it-works"],
  ["Templates", "/templates"],
  ["Case studies", "/case-studies"],
  ["System Design", "/system-design"],
  ["Pricing", "/#pricing"],
] as const;

export function LandingHeader({ startHref = "/#design" }: { startHref?: "#design" | "/#design" }) {
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();
  const pathname = usePathname();
  const closeMenu = () => setOpen(false);
  const activePage = ([, href]: (typeof navigation)[number]) =>
    pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)) ? "page" : undefined;
  const linkHref = (href: (typeof navigation)[number][1]) =>
    href === "/#pricing" && pathname === "/" ? "#pricing" : href;

  return <header className={`${styles.headerShell} ${styles.homeHeader}`}>
    <div className={styles.nav}>
      <div className={styles.brandGroup}><Brand /></div>
      <nav className={styles.navLinks} aria-label="Primary">{navigation.map((item) => <Link href={linkHref(item[1])} key={item[1]} aria-current={activePage(item)}>{item[0]}</Link>)}</nav>
      <div className={styles.navActions}>
        {pathname !== "/sign-in" && <ButtonLink href="/sign-in" variant="secondary">Sign in</ButtonLink>}
        <ThemeToggle />
        <div className={styles.navCtaWrap}>
          <ButtonLink href={startHref}>Start building <ArrowRight size={15} weight="bold" /></ButtonLink>
        </div>
      </div>
      <div className={styles.mobileActions}><ThemeToggle /><button className={styles.menuButton} disabled={!hydrated} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls="mobile-navigation" aria-label={open ? "Close navigation" : "Open navigation"}>{open ? <X size={20} /> : <List size={22} />}</button></div>
    </div>
    {open && <div id="mobile-navigation" className={styles.mobileMenu}>
      <nav aria-label="Mobile navigation">{navigation.map((item) => <Link href={linkHref(item[1])} key={item[1]} aria-current={activePage(item)} onNavigate={closeMenu}>{item[0]}<ArrowRight size={15} aria-hidden="true" /></Link>)}</nav>
      <div>
        {pathname !== "/sign-in" && <ButtonLink href="/sign-in" variant="secondary" onNavigate={closeMenu}>Sign in</ButtonLink>}
        <Link className={styles.mobileStart} href={startHref} onNavigate={closeMenu}>Start building <ArrowRight size={15} /></Link>
      </div>
    </div>}
  </header>;
}
