'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatPrice, type Product } from '@/lib/api';

const GENDER_LABEL: Record<Product['gender'], string> = {
  MEN: 'مردانه',
  WOMEN: 'زنانه',
  UNISEX: 'یونیسکس',
};

export default function ProductCard({ product }: { product: Product }) {
  const [volume, setVolume] = useState<number | null>(null);
  const selected = product.variants.find((variant) => variant.volumeMl === volume);
  const image =
    volume === 50
      ? product.image50Url ?? product.imageUrl
      : volume === 100
        ? product.image100Url ?? product.imageUrl
        : product.imageUrl;

  return (
    <article className="card">
      <Link href={`/products/${product.slug}`} className="card-media" aria-label={product.nameFa}>
        {image ? (
          // Plain img until real product photos land; then switch to next/image.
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
      <div className="card-body">
        <p className="card-brand">
          {product.brand} · {GENDER_LABEL[product.gender]}
        </p>
        <h3 className="card-title">
          <Link href={`/products/${product.slug}`}>{product.nameFa}</Link>
        </h3>
        {product.notes && <p className="card-notes">{product.notes}</p>}
        <div className="volume-row" role="group" aria-label="انتخاب حجم">
          {product.variants.map((variant) => (
            <button
              key={variant.id}
              type="button"
              className={volume === variant.volumeMl ? 'volume-btn active' : 'volume-btn'}
              onClick={() => setVolume(variant.volumeMl)}
              aria-pressed={volume === variant.volumeMl}
            >
              {variant.volumeMl.toLocaleString('fa-IR')} میل
            </button>
          ))}
        </div>
        <p className="card-stock">
          {selected
            ? selected.stock > 0
              ? 'موجود'
              : 'ناموجود'
            : 'حجم را انتخاب کنید'}
        </p>
        <p className="card-price">{formatPrice(selected?.priceToman ?? null)}</p>
      </div>
    </article>
  );
}
