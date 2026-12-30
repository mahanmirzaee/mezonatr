'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  formatNumber,
  formatPrice,
  GENDER_LABEL,
  stockLabel,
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
  // With an active discount the API serves priceToman as the effective
  // price and compareAtToman as the original; the badge shows only then.
  const discounted = product.discountPercent > 0 && Boolean(selected?.compareAtToman);
  const inStock = selected?.inStock ?? false;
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
            <img
              src={image}
              alt={`${product.nameFa} — عطر ${GENDER_LABEL[product.gender]}`}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className="card-placeholder" aria-hidden="true">
              {product.nameEn}
            </span>
          )}
          {product.isNew && <span className="badge">جدید</span>}
          {product.isBestseller && <span className="badge badge-gold">پرفروش</span>}
          {(product.notesTop || product.notesHeart || product.notesBase || product.notes) && (
            <span className="card-hover-overlay" aria-hidden="true">
              {product.scentFamily && (
                <span className="cho-family">{product.scentFamily}</span>
              )}
              <span className="cho-notes">
                {product.notesTop && (
                  <span className="cho-note">
                    <em>آغازین</em>
                    {product.notesTop}
                  </span>
                )}
                {product.notesHeart && (
                  <span className="cho-note">
                    <em>میانی</em>
                    {product.notesHeart}
                  </span>
                )}
                {product.notesBase && (
                  <span className="cho-note">
                    <em>پایانی</em>
                    {product.notesBase}
                  </span>
                )}
                {!product.notesTop && !product.notesHeart && !product.notesBase && product.notes && (
                  <span className="cho-note">{product.notes}</span>
                )}
              </span>
              <span className="cho-cta">
                مشاهده محصول
                <span className="cho-arrow">←</span>
              </span>
            </span>
          )}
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
        <p className="card-stock">{stockLabel(selected)}</p>
        <p className={discounted ? 'card-price has-discount' : 'card-price'}>
          {priced && selected?.compareAtToman ? (
            <s className="compare-price">{formatPrice(selected.compareAtToman)}</s>
          ) : null}
          {formatPrice(selected?.priceToman ?? null)}
          {discounted && (
            <span className="discount-badge">
              ٪{formatNumber(product.discountPercent)} تخفیف
            </span>
          )}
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
