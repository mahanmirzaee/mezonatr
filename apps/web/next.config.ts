import type { NextConfig } from 'next';

// Baseline security headers for every response (review fix). A strict
// Content-Security-Policy is deliberately not forced here: the app uses
// inline styles from its global stylesheet pipeline, so CSP should be
// rolled out in report-only mode first and tightened deliberately.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Product photos are local files under public/products/<slug>/ and are
  // rendered with plain <img>, so the build stays fully offline-safe.
  images: { unoptimized: true },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
