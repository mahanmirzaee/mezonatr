import type { MetadataRoute } from 'next';
import { fetchProducts } from '@/lib/api';
import { BRAND_PAGES } from '@/lib/brands';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  // Product URLs join only when the API answers; otherwise static routes.
  const { products, ok } = await fetchProducts();
  const productUrls = ok
    ? products.map((product) => ({
        url: `${base}/products/${product.slug}`,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      }))
    : [];
  return [
    { url: base, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/products`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/products?gender=MEN`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/products?gender=WOMEN`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/products?gender=UNISEX`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/finder`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/contact`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/about`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/terms`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/shipping`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/returns`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/privacy`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/brands`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/brands/others`, changeFrequency: 'weekly', priority: 0.6 },
    ...BRAND_PAGES.map((brand) => ({
      url: `${base}/brands/${brand.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
    ...productUrls,
  ];
}
