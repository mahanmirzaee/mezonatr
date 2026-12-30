import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ProductCard from '@/components/ProductCard';
import ProductDetail from '@/components/ProductDetail';
import {
  fetchProduct,
  fetchProductReviews,
  fetchProducts,
  GENDER_LABEL,
} from '@/lib/api';
import ProductReviews from '@/components/ProductReviews';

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
    // Google's standard product taxonomy for fragrance. The free-text
    // Persian category that was here before («عطر مردانه»…) is not a
    // value Google's merchant listings accept.
    category: 'Health & Beauty > Personal Care > Cosmetics > Fragrance',
    description: product.description ?? undefined,
    image: product.imageUrl ?? undefined,
  };
  // No price is ever invented: offers appear only once a real price exists.
  if (pricedVariant?.priceToman != null) {
    jsonLd.offers = {
      '@type': 'Offer',
      url: `${siteUrl}/products/${product.slug}`,
      priceCurrency: 'IRR',
      price: pricedVariant.priceToman * 10,
      availability:
        pricedVariant.inStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      // Store policy (Mezon, 2026-12-30): 7-day returns on sealed,
      // unopened items; returns are free, by mail.
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'IR',
        returnPolicyCategory:
          'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 7,
        returnMethod: 'https://schema.org/ReturnByMail',
        returnFees: 'https://schema.org/FreeReturn',
      },
      // Shipping (Mezon, 2026-12-30): Tehran is free (no delivery time
      // is published for Tehran — none was given); other cities cost
      // ۱۵۰٬۰۰۰ تومان and take 3–5 business days after 0–1 handling.
      // Amounts follow the same convention as `price` above: IRR.
      shippingDetails: [
        {
          '@type': 'OfferShippingDetails',
          shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: 'IRR' },
          shippingDestination: {
            '@type': 'DefinedRegion',
            addressCountry: 'IR',
            addressRegion: 'Tehran',
          },
        },
        {
          '@type': 'OfferShippingDetails',
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: 150_000 * 10,
            currency: 'IRR',
          },
          shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IR' },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            businessDays: {
              '@type': 'OpeningHoursSpecification',
              dayOfWeek: [
                'https://schema.org/Saturday',
                'https://schema.org/Sunday',
                'https://schema.org/Monday',
                'https://schema.org/Tuesday',
                'https://schema.org/Wednesday',
                'https://schema.org/Thursday',
              ],
            },
            handlingTime: {
              '@type': 'QuantitativeValue',
              minValue: 0,
              maxValue: 1,
              unitCode: 'DAY',
            },
            transitTime: {
              '@type': 'QuantitativeValue',
              minValue: 3,
              maxValue: 5,
              unitCode: 'DAY',
            },
          },
        },
      ],
    };
  }

  // Ratings exist only when real customers have approved reviews;
  // with none, both fields are omitted entirely (never invented).
  const reviewsData = await fetchProductReviews(slug);
  if (reviewsData && reviewsData.summary.count > 0) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: reviewsData.summary.average,
      reviewCount: reviewsData.summary.count,
    };
    if (reviewsData.items.length > 0) {
      jsonLd.review = reviewsData.items.slice(0, 5).map((review) => ({
        '@type': 'Review',
        author: { '@type': 'Person', name: review.authorName },
        datePublished: review.createdAt.slice(0, 10),
        reviewRating: { '@type': 'Rating', ratingValue: review.rating },
        reviewBody: review.body,
      }));
    }
  }

  // Breadcrumb trail as structured data, mirroring the visible
  // breadcrumb nav below (خانه → gender listing → this product) so
  // Google can show the path under the result title.
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'خانه', item: `${siteUrl}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: `عطر ${GENDER_LABEL[product.gender]}`,
        item: `${siteUrl}/products?gender=${product.gender}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: product.nameFa,
        item: `${siteUrl}/products/${product.slug}`,
      },
    ],
  };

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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c'),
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
      <ProductReviews slug={product.slug} />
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
