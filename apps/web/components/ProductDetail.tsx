'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  formatNumber,
  formatPrice,
  GENDER_LABEL,
  imageForVolume,
  type Product,
} from '@/lib/api';
import { useStore } from '@/lib/store';

export default function ProductDetail({ product }: { product: Product }) {
  const { addToCart, toggleWishlist, inWishlist, toggleCompare, inCompare } =
    useStore();
  const sorted = [...product.variants].sort((a, b) => a.volumeMl - b.volumeMl);
  const [volume, setVolume] = useState<number | null>(sorted[0]?.volumeMl ?? null);
  const [photo, setPhoto] = useState<string | null>(product.imageUrl);
  const [lightbox, setLightbox] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const selected = sorted.find((variant) => variant.volumeMl === volume) ?? sorted[0];
  const priced = selected?.priceToman !== null && selected?.priceToman !== undefined;
  const inStock = (selected?.stock ?? 0) > 0;
  const wished = inWishlist(product.slug);
  const compared = inCompare(product.slug);

  const gallery = [
    { src: product.imageUrl, label: 'عکس اصلی' },
    { src: product.imageAltUrl, label: 'عکس دوم' },
    { src: product.image50Url, label: 'حجم ۵۰ میل' },
    { src: product.image100Url, label: 'حجم ۱۰۰ میل' },
  ].filter(
    (item, index, all) =>
      item.src && all.findIndex((other) => other.src === item.src) === index,
  ) as { src: string; label: string }[];

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setLightbox(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function pickVolume(volumeMl: number) {
    setVolume(volumeMl);
    setPhoto(imageForVolume(product, volumeMl));
    setAdded(false);
  }

  function onAdd() {
    if (!selected) return;
    if (addToCart(product, selected.id, quantity)) setAdded(true);
  }

  const travellerInDescription = product.description?.includes('مسافری');

  return (
    <div className="detail">
      <div className="detail-gallery">
        <button
          type="button"
          className="detail-photo"
          onClick={() => photo && setLightbox(true)}
          aria-label="بزرگ‌نمایی عکس محصول"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={product.nameFa} />
          ) : (
            <span className="card-placeholder" aria-hidden="true">
              {product.nameEn}
            </span>
          )}
          {product.isNew && <span className="badge">جدید</span>}
          {product.isBestseller && <span className="badge badge-gold">پرفروش</span>}
        </button>
        {gallery.length > 1 && (
          <div className="detail-thumbs" role="group" aria-label="عکس‌های محصول">
            {gallery.map((item) => (
              <button
                key={item.src}
                type="button"
                className={photo === item.src ? 'thumb active' : 'thumb'}
                onClick={() => setPhoto(item.src)}
                aria-label={item.label}
                aria-pressed={photo === item.src}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.src} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="detail-info">
        <p className="card-brand">
          {product.brand} · {GENDER_LABEL[product.gender]}
          {product.concentration ? ` · ${product.concentration}` : ''}
        </p>
        <h1>{product.nameFa}</h1>
        <p className="detail-name-en" dir="ltr">
          {product.nameEn}
        </p>

        <div className="volume-row volume-row-lg" role="group" aria-label="انتخاب حجم">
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
              ? `موجود · ${formatNumber(selected.stock)} عدد`
              : 'ناموجود'
            : 'حجم را انتخاب کنید'}
        </p>
        <p className="detail-price">
          {priced && selected?.compareAtToman ? (
            <s className="compare-price">{formatPrice(selected.compareAtToman)}</s>
          ) : null}
          {formatPrice(selected?.priceToman ?? null)}
        </p>

        <div className="detail-buy">
          <div className="qty" aria-label="تعداد">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="کم کردن تعداد"
            >
              −
            </button>
            <span>{formatNumber(quantity)}</span>
            <button
              type="button"
              onClick={() =>
                setQuantity((q) => Math.min(q + 1, Math.max(selected?.stock ?? 1, 1)))
              }
              aria-label="زیاد کردن تعداد"
            >
              +
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-grow"
            onClick={onAdd}
            disabled={!priced || !inStock}
          >
            {!priced
              ? 'قیمت به‌زودی'
              : !inStock
                ? 'ناموجود'
                : added
                  ? 'به سبد اضافه شد ✓'
                  : 'افزودن به سبد خرید'}
          </button>
        </div>
        {added && (
          <p className="form-ok">
            محصول به سبد اضافه شد؛ <Link href="/cart">مشاهده‌ی سبد خرید</Link>
          </p>
        )}

        <div className="detail-toggles">
          <button
            type="button"
            className={wished ? 'btn btn-ghost active' : 'btn btn-ghost'}
            onClick={() => toggleWishlist(product)}
            aria-pressed={wished}
          >
            {wished ? '♥ در علاقه‌مندی‌ها' : '♡ علاقه‌مندی'}
          </button>
          <button
            type="button"
            className={compared ? 'btn btn-ghost active' : 'btn btn-ghost'}
            onClick={() => toggleCompare(product)}
            aria-pressed={compared}
          >
            مقایسه
          </button>
        </div>

        <dl className="spec-list">
          {product.notesTop && (
            <>
              <dt>نت‌های آغازین</dt>
              <dd>{product.notesTop}</dd>
            </>
          )}
          {product.notesHeart && (
            <>
              <dt>نت‌های میانی</dt>
              <dd>{product.notesHeart}</dd>
            </>
          )}
          {product.notesBase && (
            <>
              <dt>نت‌های پایانی</dt>
              <dd>{product.notesBase}</dd>
            </>
          )}
          {!product.notesTop && product.notes && (
            <>
              <dt>نت‌ها</dt>
              <dd>{product.notes}</dd>
            </>
          )}
          {product.scentFamily && (
            <>
              <dt>خانواده‌ی بویایی</dt>
              <dd>{product.scentFamily}</dd>
            </>
          )}
          {product.season && (
            <>
              <dt>فصل مناسب</dt>
              <dd>{product.season}</dd>
            </>
          )}
          {product.concentration && (
            <>
              <dt>غلظت</dt>
              <dd>{product.concentration}</dd>
            </>
          )}
        </dl>

        {product.description && (
          <div className="detail-description">
            <h2>درباره‌ی این عطر</h2>
            {product.description
              .split(/\n+/)
              .filter(Boolean)
              .map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
          </div>
        )}
        {!travellerInDescription && (
          <p className="note-box">
            شیشه‌ی اورجینال این عطر نیز به‌صورت سفارشی و مسافری از خارج تهیه
            می‌شود و تحویل آن حدود پانزده روز کاری زمان می‌برد.
          </p>
        )}
        <p className="note-box">
          با خرید دو عطر، یک اتومایزر هدیه می‌گیرید. در تهران پرداخت در محل و
          ارسال رایگان است و برای شهرستان‌ها پرداخت کارت‌به‌کارت پس از تأیید
          سفارش انجام می‌شود.
        </p>
      </div>

      {lightbox && photo && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="عکس بزرگ محصول"
          onClick={() => setLightbox(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt={product.nameFa} />
          <button type="button" className="lightbox-close" aria-label="بستن">
            ×
          </button>
        </div>
      )}
    </div>
  );
}
