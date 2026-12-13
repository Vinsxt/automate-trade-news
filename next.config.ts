import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { merchantPrototype, merchantTrialEnabled } from "./src/lib/merchant-prototype";

export default function nextConfig(phase: string): NextConfig {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  const challengeOrigin = "https://challenges.cloudflare.com";
  // Next's prerendered App Router shells need its inline bootstrap and Flight data.
  const policy = (challenge: boolean) => [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : challenge ? ` ${challengeOrigin}` : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    ...(challenge ? [`frame-src ${challengeOrigin}`] : []),
    "frame-ancestors 'none'",
  ].join("; ");

  return {
    cacheComponents: true,
    partialPrefetching: true,
    poweredByHeader: false,
    outputFileTracingIncludes: merchantPrototype ? (merchantTrialEnabled() ? {
      "/api/regulations/ask": ["./.deploy/e5-tokenizer.json"],
    } : {}) : {
      "/api/regulations/ask": ["./.deploy/e5-tokenizer.json"],
      "/api/regulations/search": ["./.deploy/e5-tokenizer.json"],
    },
    async headers() {
      return [
        {
          source: "/:path*",
          headers: [
            { key: "Content-Security-Policy", value: policy(!dev && !merchantPrototype) },
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "X-Frame-Options", value: "DENY" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(), payment=(), usb=()" },
            // Browsers only honor HSTS on an HTTPS response.
            ...(!dev ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
          ],
        },
        ...(!dev && merchantTrialEnabled() ? [{
          source: "/regulations",
          headers: [{ key: "Content-Security-Policy", value: policy(true) }],
        }] : []),
        {
          source: "/api/:path*",
          headers: [{ key: "Cache-Control", value: "private, no-store" }],
        },
      ];
    },
  };
}
