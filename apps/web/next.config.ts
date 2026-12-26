import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Product photos are local files under public/products/<slug>/ and are
  // rendered with plain <img>, so the build stays fully offline-safe.
  images: { unoptimized: true },
};

export default nextConfig;
