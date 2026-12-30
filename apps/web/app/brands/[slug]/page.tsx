import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ProductCard from '@/components/ProductCard';
import { fetchProducts, formatNumber } from '@/lib/api';
import { brandPageBySlug } from '@/lib/brands';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const brand = brandPageBySlug(slug);
  if (!brand) return { title: 'برند پیدا نشد' };
  const title = `عطرهای ${brand.nameFa}`;
  const description = `خرید عطرهای ${brand.nameFa} در مزون عطر؛ ${brand.intro.split('.')[0]}.`;
  return {
    title,
    description,
    alternates: { canonical: `/brands/${slug}` },
    openGraph: {
      title: `${title} | مزون عطر`,
      description,
      locale: 'fa_IR',
      type: 'website',
    },
  };
}

export default async function BrandPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const brand = brandPageBySlug(slug);
  if (!brand) notFound();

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

  const items = products.filter((product) =>
    brand.catalogNames.includes(product.brand),
  );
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
        name: `عطرهای ${brand.nameFa}`,
        item: `${siteUrl}/brands/${brand.slug}`,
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
        <span aria-current="page">عطرهای {brand.nameFa}</span>
      </nav>
      <h1 className="section-title">عطرهای {brand.nameFa}</h1>
      <p className="brand-intro">{brand.intro}</p>
      {items.length === 0 ? (
        <div className="empty-state">
          <p>محصولی از این برند در حال حاضر در فروشگاه نیست.</p>
          <Link href="/products" className="btn btn-primary">
            مشاهده‌ی همه‌ی محصولات
          </Link>
        </div>
      ) : (
        <>
          <p className="result-count">
            {formatNumber(items.length)} محصول از {brand.nameFa}
          </p>
          <section className="grid" aria-label={`عطرهای ${brand.nameFa}`}>
            {items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </section>
        </>
      )}
    </>
  );
}
