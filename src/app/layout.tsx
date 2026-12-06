import type { Metadata } from "next";
import Script from "next/script";
import { ProductAnalytics } from "@/components/analytics/product-analytics";
import { analyticsAvailable } from "@/lib/analytics/product";
import "animate.css";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/dm-sans";
import "@xyflow/react/dist/style.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "BuildRAX — Architecture with clarity", template: "%s · BuildRAX" },
  description: "Design, review and document software architecture with a semantic canvas and AI assistance.",
  metadataBase: new URL(process.env.URL || "http://localhost:3000"),
};

const themeScript = `(() => {
  let stored;
  try { stored = localStorage.getItem("buildrax-theme"); } catch {}
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = stored === "dark" || (!stored && prefersDark) ? "dark" : "light";
})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth">
      <body>
        <Script id="buildrax-theme" strategy="beforeInteractive">{themeScript}</Script>
        {children}
        {analyticsAvailable && <ProductAnalytics />}
      </body>
    </html>
  );
}
