import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ProductCard from '@/components/ProductCard';
import ProductDetail from '@/components/ProductDetail';
import { fetchProduct, fetchProducts, GENDER_LABEL } from '@/lib/api';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { product } = await fetchProduct(slug);
  if (!product) return { title: 'محصول پیدا نشد' };
  const description =
    product.description?.split(/\n+/)[0] ??
    `${product.nameFa} از ${product.brand}، عطر ${GENDER_LABEL[product.gender]} در مزون عطر با حجم‌های ۵۰ و ۱۰۰ میل.`;
  return {
    title: product.nameFa,
    description,
    alternates: { canonical: `/products/${slug}` },
    openGraph: {
      title: `${product.nameFa} | مزون عطر`,
      description,
      locale: 'fa_IR',
      type: 'website',
      images: product.imageUrl ? [{ url: product.imageUrl }] : undefined,
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { product, ok } = await fetchProduct(slug);
  if (!product) {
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
    notFound();
  }

  const { products: sameGender } = await fetchProducts({ gender: product.gender });
  const related = sameGender
    .filter((candidate) => candidate.slug !== product.slug)
    .sort((a, b) => {
      const aSameFamily =
        product.scentFamily && a.scentFamily === product.scentFamily ? 0 : 1;
      const bSameFamily =
        product.scentFamily && b.scentFamily === product.scentFamily ? 0 : 1;
      return aSameFamily - bSameFamily;
    })
    .slice(0, 4);

  const pricedVariant = product.variants.find(
    (variant) => variant.priceToman !== null,
  );
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    url: `${siteUrl}/products/${product.slug}`,
    name: product.nameFa,
    alternateName: product.nameEn,
    brand: { '@type': 'Brand', name: product.brand },
    category: `عطر ${GENDER_LABEL[product.gender]}`,
    description: product.description ?? undefined,
    image: product.imageUrl ?? undefined,
  };
  // No price is ever invented: offers appear only once a real price exists.
  if (pricedVariant?.priceToman != null) {
    jsonLd.offers = {
      '@type': 'Offer',
      priceCurrency: 'IRR',
      price: pricedVariant.priceToman * 10,
      availability:
        pricedVariant.inStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
    };
  }

  return (
    <>
      <script
        type="application/ld+json"
        // Escape "<" so a product field can never close the script tag
        // early (review fix); the JSON stays valid.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <nav className="breadcrumb" aria-label="مسیر صفحه">
        <Link href="/">خانه</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/products?gender=${product.gender}`}>
          عطر {GENDER_LABEL[product.gender]}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{product.nameFa}</span>
      </nav>
      <ProductDetail product={product} />
      {related.length > 0 && (
        <section className="home-section reveal" aria-label="محصولات مرتبط">
          <h2 className="section-title">شاید این‌ها را هم بپسندید</h2>
          <div className="row-scroll">
            {related.map((candidate) => (
              <ProductCard key={candidate.id} product={candidate} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
