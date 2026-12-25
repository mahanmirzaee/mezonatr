import type { Metadata } from 'next';
import ProductCard from '@/components/ProductCard';
import { fetchProducts, type Gender } from '@/lib/api';

const TITLES: Record<string, string> = {
  MEN: 'عطر مردانه',
  WOMEN: 'عطر زنانه',
  UNISEX: 'عطر یونیسکس',
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ gender?: string }>;
}): Promise<Metadata> {
  const { gender } = await searchParams;
  const title = (gender && TITLES[gender]) || 'همه‌ی محصولات';
  return {
    title,
    description: `${title} در مزون عطر، در حجم‌های ۵۰ و ۱۰۰ میل.`,
  };
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ gender?: string; search?: string }>;
}) {
  const { gender, search } = await searchParams;
  const validGender =
    gender === 'MEN' || gender === 'WOMEN' || gender === 'UNISEX'
      ? (gender as Gender)
      : undefined;
  const { products, usingFallback } = await fetchProducts({
    gender: validGender,
    search,
  });
  const title = (validGender && TITLES[validGender]) || 'همه‌ی محصولات';

  return (
    <>
      <h1 className="section-title">{title}</h1>
      {usingFallback && (
        <p className="dev-banner">
          حالت نمایشی توسعه: سرور محصولات هنوز کاتالوگ واقعی ندارد و این کارت‌ها نمونه‌اند.
        </p>
      )}
      {products.length === 0 ? (
        <p>محصولی در این دسته پیدا نشد.</p>
      ) : (
        <section className="grid" aria-label={title}>
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </section>
      )}
    </>
  );
}
