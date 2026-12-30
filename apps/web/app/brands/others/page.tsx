import type { Metadata } from 'next';
import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { fetchProducts, formatNumber, type Product } from '@/lib/api';
import { brandPageFor } from '@/lib/brands';

export const metadata: Metadata = {
  title: 'سایر برندها',
  description:
    'همه‌ی برندهای دیگر مزون عطر؛ خانه‌هایی که هر کدام چند عطر برگزیده در فروشگاه دارند، از نیشانه و میسون فرانسیس کورکجان تا هرمس و لالیک.',
  alternates: { canonical: '/brands/others' },
  openGraph: {
    title: 'سایر برندها | مزون عطر',
    description:
      'همه‌ی برندهای دیگر مزون عطر؛ خانه‌هایی که هر کدام چند عطر برگزیده در فروشگاه دارند.',
    locale: 'fa_IR',
    type: 'website',
  },
};

export default async function OtherBrandsPage() {
  const { products, ok } = await fetchProducts();
  if (!ok) {
    return (
      <div className="empty-state" role="alert">
        <p>ارتباط با سرور محصولات برقرار نشد؛ کمی بعد دوباره تلاش کنید.</p>
        <Link href="/products" className="btn btn-primary">
          بازگشت به محصولات
        </Link>
      </div>
    );
  }

  // Every brand without its own landing page, grouped with its products.
  // «نامشخص» is a catalog placeholder, not a house, so it is not listed
  // as a brand here (its products still live on /products).
  const groups = new Map<string, Product[]>();
  for (const product of products) {
    if (product.brand === 'نامشخص') continue;
    if (brandPageFor(product.brand)) continue;
    const list = groups.get(product.brand) ?? [];
    list.push(product);
    groups.set(product.brand, list);
  }
  const sorted = [...groups.entries()].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'fa'),
  );
  const total = sorted.reduce((sum, [, items]) => sum + items.length, 0);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'خانه', item: `${siteUrl}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'برندها',
        item: `${siteUrl}/brands`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'سایر برندها',
        item: `${siteUrl}/brands/others`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c'),
        }}
      />
      <nav className="breadcrumb" aria-label="مسیر صفحه">
        <Link href="/">خانه</Link>
        <span aria-hidden="true">/</span>
        <Link href="/brands">برندها</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">سایر برندها</span>
      </nav>
      <h1 className="section-title">سایر برندها</h1>
      <p className="brand-intro">
        در مزون عطر فقط چند نام بزرگ نیست؛ ده‌ها خانه‌ی عطر دیگر هم هر کدام
        با چند ساخته‌ی برگزیده حضور دارند. همه‌ی آن‌ها را این‌جا، برند به
        برند، می‌بینید.
      </p>
      {sorted.length === 0 ? (
        <div className="empty-state">
          <p>در حال حاضر برند دیگری در فروشگاه نیست.</p>
          <Link href="/products" className="btn btn-primary">
            مشاهده‌ی همه‌ی محصولات
          </Link>
        </div>
      ) : (
        <>
          <p className="result-count">
            {formatNumber(total)} محصول از {formatNumber(sorted.length)} برند
          </p>
          {sorted.map(([brand, items]) => (
            <section
              key={brand}
              className="brand-group"
              aria-label={`عطرهای ${brand}`}
            >
              <h2 className="brand-group-title">
                {brand}
                <span className="brand-group-count">
                  {formatNumber(items.length)} محصول
                </span>
              </h2>
              <div className="grid">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}
