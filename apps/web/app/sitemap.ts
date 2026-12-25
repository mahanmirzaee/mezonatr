import type { MetadataRoute } from 'next';
import { fetchProducts } from '@/lib/api';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const { products, usingFallback } = await fetchProducts();
  const productUrls = usingFallback
    ? []
    : products.map((product) => ({
        url: `${base}/products/${product.slug}`,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      }));
  return [
    { url: base, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/products`, changeFrequency: 'daily', priority: 0.9 },
    ...productUrls,
  ];
}
