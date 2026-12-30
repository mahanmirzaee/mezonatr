import type { Metadata } from 'next';
import Link from 'next/link';
import { fetchProducts, formatNumber } from '@/lib/api';
import { BRAND_PAGES } from '@/lib/brands';

export const metadata: Metadata = {
  title: 'برندها',
  description:
    'خانه‌های عطر مزون عطر؛ از دیور و شانل تا کرید و آمواج. هر برند را با معرفی کوتاه و گزیده‌ی عطرهایش ببینید.',
  alternates: { canonical: '/brands' },
  openGraph: {
    title: 'برندها | مزون عطر',
    description:
      'خانه‌های عطر مزون عطر؛ از دیور و شانل تا کرید و آمواج. هر برند را با معرفی کوتاه و گزیده‌ی عطرهایش ببینید.',
    locale: 'fa_IR',
    type: 'website',
  },
};

export default async function BrandsIndexPage() {
  const { products, ok } = await fetchProducts();
  const counts = new Map<string, number>();
  let othersCount = 0;
  if (ok) {
    for (const brand of BRAND_PAGES) {
      counts.set(
        brand.slug,
        products.filter((product) => brand.catalogNames.includes(product.brand))
          .length,
      );
    }
    const pagedNames = new Set(BRAND_PAGES.flatMap((brand) => brand.catalogNames));
    othersCount = products.filter(
      (product) =>
        !pagedNames.has(product.brand) && product.brand !== 'نامشخص',
    ).length;
  }

  return (
    <>
      <nav className="breadcrumb" aria-label="مسیر صفحه">
        <Link href="/">خانه</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">برندها</span>
      </nav>
      <h1 className="section-title">برندهای مزون عطر</h1>
      <p className="brand-intro">
        هر خانه‌ی عطر، جهان و امضای خودش را دارد. برند محبوب‌تان را انتخاب کنید
        تا داستان و گزیده‌ی عطرهایش را ببینید.
      </p>
      <section className="grid brand-grid" aria-label="برندها">
        {BRAND_PAGES.map((brand) => (
          <Link
            key={brand.slug}
            href={`/brands/${brand.slug}`}
            className="brand-card"
          >
            <span className="brand-card-band" aria-hidden="true">
              {brand.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className={
                    brand.logoWide
                      ? 'brand-card-logo'
                      : 'brand-card-logo brand-card-logo-tall'
                  }
                  src={brand.logo}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <span className="brand-card-latin latin-display">
                  {brand.nameEn}
                </span>
              )}
            </span>
            <span className="brand-card-body">
              <span className="brand-card-name">عطرهای {brand.nameFa}</span>
              {ok && (
                <span className="brand-card-count">
                  {formatNumber(counts.get(brand.slug) ?? 0)} محصول
                </span>
              )}
            </span>
          </Link>
        ))}
        <Link href="/brands/others" className="brand-card">
          <span className="brand-card-band" aria-hidden="true">
            <span className="brand-card-latin latin-display">✦</span>
          </span>
          <span className="brand-card-body">
            <span className="brand-card-name">سایر برندها</span>
            {ok && (
              <span className="brand-card-count">
                {formatNumber(othersCount)} محصول از برندهای دیگر
              </span>
            )}
          </span>
        </Link>
      </section>
    </>
  );
}
