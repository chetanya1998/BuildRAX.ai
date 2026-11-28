import type { Route } from "next";
import Link, { type LinkProps } from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./ui.module.css";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "tertiary"; children: ReactNode };

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  return <button className={`${styles.button} ${styles[variant]} ${className}`} {...props} />;
}

export function ButtonLink<T extends string>({ href, variant = "primary", children, className = "", onNavigate }: { href: Route<T>; variant?: "primary" | "secondary" | "tertiary"; children: ReactNode; className?: string; onNavigate?: LinkProps<T>["onNavigate"] }) {
  return <Link href={href} className={`${styles.button} ${styles[variant]} ${className}`} onNavigate={onNavigate}>{children}</Link>;
}
