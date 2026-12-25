import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductCard from '@/components/ProductCard';
import { fetchProduct } from '@/lib/api';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await fetchProduct(slug);
  if (!product) return { title: 'محصول پیدا نشد' };
  return {
    title: product.nameFa,
    description:
      product.description ??
      `${product.nameFa} از ${product.brand} در مزون عطر، حجم‌های ۵۰ و ۱۰۰ میل.`,
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await fetchProduct(slug);
  if (!product) notFound();

  return (
    <article className="product-detail">
      <div>
        <h1>{product.nameFa}</h1>
        <p>{product.brand}</p>
        {product.description && <p>{product.description}</p>}
        {product.notes && (
          <p>
            <strong>نت‌ها:</strong> {product.notes}
          </p>
        )}
        {product.season && (
          <p>
            <strong>فصل مناسب:</strong> {product.season}
          </p>
        )}
        <p>با خرید دو عطر، یک اتومایزر هدیه بگیرید.</p>
        <p>تهران: پرداخت در محل · شهرستان: کارت‌به‌کارت پس از تأیید سفارش و موجودی.</p>
      </div>
      <ProductCard product={product} />
    </article>
  );
}
