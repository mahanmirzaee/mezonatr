'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  formatNumber,
  formatPrice,
  GENDER_LABEL,
  type Product,
} from '@/lib/api';
import { useStore } from '@/lib/store';

export default function ProductCard({ product }: { product: Product }) {
  const { addToCart, toggleWishlist, inWishlist, toggleCompare, inCompare } =
    useStore();
  const sorted = [...product.variants].sort((a, b) => a.volumeMl - b.volumeMl);
  const [volume, setVolume] = useState<number | null>(sorted[0]?.volumeMl ?? null);
  const [added, setAdded] = useState(false);

  const selected = sorted.find((variant) => variant.volumeMl === volume) ?? sorted[0];
  // One photo per product: always the main shot, volume never swaps it.
  const image = product.imageUrl;
  const priced = selected?.priceToman !== null && selected?.priceToman !== undefined;
  const inStock = (selected?.stock ?? 0) > 0;
  const wished = inWishlist(product.slug);
  const compared = inCompare(product.slug);

  function pickVolume(volumeMl: number) {
    setVolume(volumeMl);
    setAdded(false);
  }

  function onAdd() {
    if (!selected) return;
    if (addToCart(product, selected.id)) setAdded(true);
  }

  return (
    <article className="card">
      <div className="card-media-wrap">
        <Link
          href={`/products/${product.slug}`}
          className="card-media"
          aria-label={product.nameFa}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt={product.nameFa} loading="lazy" />
          ) : (
            <span className="card-placeholder" aria-hidden="true">
              {product.nameEn}
            </span>
          )}
          {product.isNew && <span className="badge">جدید</span>}
          {product.isBestseller && <span className="badge badge-gold">پرفروش</span>}
        </Link>
        <button
          type="button"
          className={wished ? 'icon-btn active' : 'icon-btn'}
          onClick={() => toggleWishlist(product)}
          aria-pressed={wished}
          aria-label={wished ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
          title="علاقه‌مندی‌ها"
        >
          {wished ? '♥' : '♡'}
        </button>
      </div>
      <div className="card-body">
        <p className="card-brand">
          {product.brand} · {GENDER_LABEL[product.gender]}
        </p>
        <h3 className="card-title">
          <Link href={`/products/${product.slug}`}>{product.nameFa}</Link>
        </h3>
        {(product.notesTop || product.notes) && (
          <p className="card-notes">{product.notesTop ?? product.notes}</p>
        )}
        <div className="volume-row" role="group" aria-label="انتخاب حجم">
          {sorted.map((variant) => (
            <button
              key={variant.id}
              type="button"
              className={
                volume === variant.volumeMl ? 'volume-btn active' : 'volume-btn'
              }
              onClick={() => pickVolume(variant.volumeMl)}
              aria-pressed={volume === variant.volumeMl}
            >
              {formatNumber(variant.volumeMl)} میل
            </button>
          ))}
        </div>
        <p className="card-stock">
          {selected
            ? inStock
              ? // Exact stock counts are internal (review fix): only a
                // low-stock hint is shown, and only when it is nearly gone.
                selected.stock <= 10
                ? `تنها ${formatNumber(selected.stock)} عدد مانده`
                : 'موجود'
              : 'ناموجود'
            : 'حجم را انتخاب کنید'}
        </p>
        <p className="card-price">
          {priced && selected?.compareAtToman ? (
            <s className="compare-price">{formatPrice(selected.compareAtToman)}</s>
          ) : null}
          {formatPrice(selected?.priceToman ?? null)}
        </p>
        <div className="card-actions">
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={onAdd}
            disabled={!priced || !inStock}
          >
            {!priced
              ? 'قیمت به‌زودی'
              : !inStock
                ? 'ناموجود'
                : added
                  ? 'به سبد اضافه شد ✓'
                  : 'افزودن به سبد'}
          </button>
          <button
            type="button"
            className={compared ? 'btn btn-ghost active' : 'btn btn-ghost'}
            onClick={() => toggleCompare(product)}
            aria-pressed={compared}
            title="افزودن به مقایسه"
          >
            مقایسه
          </button>
        </div>
      </div>
    </article>
  );
}
