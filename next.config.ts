import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

/* Security headers for the Next.js/OpenNext web worker.
   CSP notes:
   - The app shell ships a tiny pre-paint theme script and Next.js
     hydration inline scripts, so script-src includes 'unsafe-inline'
     for this static SPA build. 'unsafe-eval' is only added in dev.
   - style-src needs 'unsafe-inline' because components set CSS custom
     properties and inline style attributes.
   - The API is served same-origin under /api/v1 via the worker service
     binding, so connect-src stays self-only for network calls.
   - connect-src must ALSO allow blob: — the live preview renders the
     master PDF/DOCX from an object URL (pdf.js uses XHR and the DOCX
     viewer uses fetch on blob: URLs). Without blob: the browser blocks
     the read and the preview fails with "Unexpected server response
     (0) while retrieving PDF" / "NetworkError when attempting to
     fetch resource." */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  ...(isProd
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  /* Tree-shake barrel packages into direct imports for smaller/faster bundles. */
  experimental: {
    optimizePackageImports: ["lucide-react", "date-fns"],
  },
  compiler: {
    removeConsole: isProd ? { exclude: ["error", "warn"] } : false,
  },
  /* allow the sandbox preview proxy origin during development */
  allowedDevOrigins: ["*.space-z.ai", "localhost", "127.0.0.1"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        /* Hashed build assets are immutable in production. In dev the
           Turbopack chunk names are NOT content-hashed, so caching them
           as immutable makes the browser keep an old chunk after edits
           (e.g. "module factory is not available" HMR runtime errors).
           Keep dev assets uncached. */
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: isProd ? "public, max-age=31536000, immutable" : "no-store, max-age=0",
          },
        ],
      },
      {
        source: "/og-image.png",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
      },
    ];
  },
  /* Development convenience: the sandbox preview gateway routes
     ?XTransformPort=3001 straight to the API service, but direct
     localhost access (and any unparametrised /api/v1 request) lands
     on Next — proxy it to the API mini-service so both paths work. */
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: "http://localhost:3001/api/v1/:path*",
      },
    ];
  },
};

export default nextConfig;
