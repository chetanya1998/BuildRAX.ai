import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";
const analyticsHost = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.startsWith("phc_")
  ? ` https://${process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "eu" : "us"}.i.posthog.com`
  : "";
const captchaHost = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? " https://challenges.cloudflare.com" : "";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}${captchaHost}`,
      captchaHost ? `frame-src${captchaHost}` : "",
      `connect-src 'self' https://*.supabase.co wss://*.supabase.co${analyticsHost}`,
      "object-src 'none'",
      isProduction ? "upgrade-insecure-requests" : "",
    ].filter(Boolean).join("; "),
  },
  ...(isProduction ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig: NextConfig = {
  // NETLIFY is supplied during the build, not guaranteed in serverless functions.
  env: { BUILD_RAX_NETLIFY: process.env.NETLIFY === "true" ? "true" : "false" },
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: true,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
