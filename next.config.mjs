/** @type {import('next').NextConfig} */

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://motoxplus.com";
const IS_PROD = process.env.NODE_ENV === "production";

const securityHeaders = [
  // Prevent clickjacking
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Prevent MIME-type sniffing
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Referrer policy
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Permissions policy — deny unused browser APIs
  {
    key: "Permissions-Policy",
    // geolocation=(self): the customer signup form's "Use current location" (src/lib/customer/locate.ts).
    value: "camera=(), microphone=(), geolocation=(self), payment=(self), interest-cohort=()",
  },
  // HSTS — 2 years, include subdomains + preload. Prod-only: the dev server
  // is plain HTTP, and a browser that ever receives this header for
  // localhost will force-upgrade all future localhost requests to HTTPS,
  // breaking local dev until the HSTS entry is manually cleared.
  ...(IS_PROD
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
  // Legacy XSS filter
  { key: "X-XSS-Protection", value: "1; mode=block" },
  // DNS prefetch control
  { key: "X-DNS-Prefetch-Control", value: "on" },
  // Content Security Policy
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // Next.js inline scripts + Razorpay checkout SDK
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://cdn.razorpay.com",
      "style-src 'self' 'unsafe-inline'",
      // Images: self, blob, data URIs, R2 CDN, Unsplash
      "img-src 'self' blob: data: https://*.r2.dev https://pub-966fa80d99d64e388b250232523a507f.r2.dev https://images.unsplash.com https://motoxplus.com",
      // Video (VideoPlate, src/components/ui/video-plate.tsx) — was previously unset,
      // which falls back to default-src 'self' and silently blocks any R2-hosted video.
      "media-src 'self' blob: https://*.r2.dev https://pub-966fa80d99d64e388b250232523a507f.r2.dev https://motoxplus.com",
      "font-src 'self'",
      // API calls: self + Razorpay APIs + R2 (presigned uploads from the admin/dealer
      // image uploaders PUT directly to R2 from the browser)
      // + OpenStreetMap Nominatim: reverse geocoding for "Use current location" at /signup.
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://*.r2.dev https://pub-966fa80d99d64e388b250232523a507f.r2.dev https://nominatim.openstreetmap.org",
      // Razorpay checkout iframe
      "frame-src https://api.razorpay.com https://checkout.razorpay.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
      // Prod-only: would force dev's plain-HTTP fetches/RSC requests to HTTPS
      ...(IS_PROD ? ["upgrade-insecure-requests"] : []),
    ].join("; "),
  },
];

const nextConfig = {
  // Hide "X-Powered-By: Next.js" response header
  poweredByHeader: false,

  // Compress responses (gzip) — Nginx will handle brotli on top
  compress: true,

  async headers() {
    return [
      {
        // Apply security headers to all routes
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // Aggressive caching for Next.js static assets (_next/static) — prod only.
        // In dev this same path also serves HMR bookkeeping files
        // (_buildManifest.js, webpack hot-update manifests) whose content
        // changes on every restart; caching them "immutable" made the browser
        // keep using a stale build manifest against a freshly restarted dev
        // server, producing "options.factory ... reading 'call'" errors.
        source: "/_next/static/:path*",
        headers: IS_PROD
          ? [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }]
          : [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        // No caching for API routes
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },

  async redirects() {
    return [
      // Force www → non-www (adjust if you prefer www)
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.motoxplus.com" }],
        destination: "https://motoxplus.com/:path*",
        permanent: true,
      },
      // The old catch-all "Commercial" vehicle category was split into segments (Flyway V8).
      { source: "/vehicles/commercial", destination: "/vehicles#commercial", permanent: true },
    ];
  },

  async rewrites() {
    return [
      // Android APK — the file lives in the Cloudflare R2 bucket (motoxplus-assets)
      // but is served under our own origin so the floating "Get the Android App"
      // badge's `download` attribute works (same-origin) and the URL stays on-brand.
      // R2 sets Content-Type + Content-Disposition: attachment, so one click saves
      // the file. Upload a new build with:
      //   wrangler r2 object put motoxplus-assets/downloads/motoxplus.apk \
      //     --file app-release.apk \
      //     --content-type application/vnd.android.package-archive \
      //     --content-disposition 'attachment; filename="motoxplus.apk"' --remote
      // Site search lives in the Java API (backend-java SearchController). In production
      // Nginx routes /api/search straight to Java; this rewrite covers `next dev` and any
      // deployment where Next.js is hit directly. There is deliberately no Next.js route.
      {
        source: "/api/search",
        destination: `${(process.env.JAVA_API_URL || "http://127.0.0.1:8080").replace(/\/+$/, "")}/api/search`,
      },
      // The versioned API (vendor onboarding, vendor review, marketplace) is Java-only; same arrangement as
      // /api/search: Nginx sends /api/v1/ to Java in production, this rewrite covers `next dev`.
      {
        source: "/api/v1/:path*",
        destination: `${(process.env.JAVA_API_URL || "http://127.0.0.1:8080").replace(/\/+$/, "")}/api/v1/:path*`,
      },
      {
        source: "/downloads/motoxplus.apk",
        destination:
          "https://pub-966fa80d99d64e388b250232523a507f.r2.dev/downloads/motoxplus.apk",
      },
    ];
  },

  images: {
    // Use WebP/AVIF for all Next.js optimized images
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
    // Tuned for a catalogue/portal app rather than Next's general-purpose defaults,
    // which over-generate sizes this app never requests (e.g. 3840px devices).
    deviceSizes: [390, 640, 828, 1080, 1200, 1440, 1920],
    imageSizes: [64, 96, 128, 256, 384],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.r2.dev",
      },
      {
        protocol: "https",
        hostname: "pub-966fa80d99d64e388b250232523a507f.r2.dev",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "motoxplus.com",
      },
    ],
  },

  // Packages that should not be bundled for server components (stable since Next 15).
  // ioredis added alongside the instrumentation.ts/instrumentation-node.ts split — this
  // keeps it a genuine Node require on the server target too, rather than something
  // webpack tries to bundle (which is what broke that target originally).
  serverExternalPackages: ["@prisma/client", "bcryptjs", "sharp", "ioredis"],

  experimental: {
    // Optimize package imports (tree-shake icon libs, etc.) — extended to cover every
    // Radix primitive now actually adopted in src/components/ui/ (previously only
    // react-dialog was listed, despite the others being installed dependencies).
    optimizePackageImports: [
      "lucide-react",
      "framer-motion",
      "@radix-ui/react-dialog",
      "@radix-ui/react-tabs",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-toast",
      "@radix-ui/react-avatar",
      "@radix-ui/react-progress",
    ],
  },

  // Webpack customization
  webpack(config, { isServer }) {
    // Suppress "Critical dependency" warnings from ioredis/optional deps
    config.ignoreWarnings = [
      { module: /node_modules\/ioredis/ },
    ];
    return config;
  },
};

export default nextConfig;
