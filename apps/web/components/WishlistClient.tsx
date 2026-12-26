'use client';

import Link from 'next/link';
import { useStore } from '@/lib/store';
import ProductCard from './ProductCard';

export default function WishlistClient() {
  const { wishlist, ready } = useStore();
  if (!ready) return <p className="empty-state">در حال بارگذاری…</p>;
  if (wishlist.length === 0) {
    return (
      <div className="empty-state">
        <p>هنوز عطری به علاقه‌مندی‌ها اضافه نکرده‌اید.</p>
        <Link href="/products" className="btn btn-primary">
          مشاهده‌ی محصولات
        </Link>
      </div>
    );
  }
  return (
    <section className="grid" aria-label="علاقه‌مندی‌ها">
      {wishlist.map((product) => (
        <ProductCard key={product.slug} product={product} />
      ))}
    </section>
  );
}
