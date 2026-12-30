'use client';

import Link from 'next/link';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {
  formatNumber,
  formatPrice,
  GENDER_LABEL,
  stockLabel,
  type Product,
} from '@/lib/api';
import { useStore, type PackType } from '@/lib/store';
import { brandPageFor } from '@/lib/brands';

export default function ProductDetail({ product }: { product: Product }) {
  const brandPage = brandPageFor(product.brand);
  const { addToCart, toggleWishlist, inWishlist, toggleCompare, inCompare } =
    useStore();
  const sorted = [...product.variants].sort((a, b) => a.volumeMl - b.volumeMl);
  const [volume, setVolume] = useState<number | null>(sorted[0]?.volumeMl ?? null);
  // Pack is a deliberate choice: nothing is pre-selected, and the buy
  // button stays disabled until the customer picks one of the two.
  const [pack, setPack] = useState<PackType | null>(null);
  // Gallery: the main photo plus the alt shot when one exists (the alt
  // image was stored all along but never displayed). Products with a
  // single photo render exactly as before — no thumbnails, no swipe.
  const photos: string[] = [];
  for (const candidate of [product.imageUrl, product.imageAltUrl]) {
    if (candidate && !photos.includes(candidate)) photos.push(candidate);
  }
  const [photoIndex, setPhotoIndex] = useState(0);
  const photo = photos[photoIndex] ?? photos[0] ?? null;
  const [lightbox, setLightbox] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const suppressPhotoClick = useRef(false);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const selected = sorted.find((variant) => variant.volumeMl === volume) ?? sorted[0];
  const priced = selected?.priceToman !== null && selected?.priceToman !== undefined;
  const discounted = product.discountPercent > 0 && Boolean(selected?.compareAtToman);
  const inStock = selected?.inStock ?? false;
  const wished = inWishlist(product.slug);
  const compared = inCompare(product.slug);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setLightbox(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function pickVolume(volumeMl: number) {
    setVolume(volumeMl);
    setAdded(false);
  }

  function pickPack(packType: PackType) {
    setPack(packType);
    setAdded(false);
  }

  function onAdd() {
    if (!selected || !pack) return;
    if (addToCart(product, selected.id, quantity, pack)) setAdded(true);
  }

  function stepPhoto(step: 1 | -1) {
    setPhotoIndex(
      (index) => (index + step + photos.length) % photos.length,
    );
  }

  function onPhotoClick() {
    // A swipe ends in a click on the photo button; that click must not
    // open the lightbox.
    if (suppressPhotoClick.current) {
      suppressPhotoClick.current = false;
      return;
    }
    if (photo) setLightbox(true);
  }

  function onPhotoKeyDown(event: ReactKeyboardEvent) {
    if (photos.length < 2) return;
    // RTL: the next photo sits to the left.
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepPhoto(1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepPhoto(-1);
    }
  }

  function onGalleryTouchStart(event: ReactTouchEvent) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function onGalleryTouchEnd(event: ReactTouchEvent) {
    if (touchStartX.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40 || photos.length < 2) return;
    suppressPhotoClick.current = true;
    // RTL: swiping left moves to the next photo.
    stepPhoto(delta < 0 ? 1 : -1);
  }

  const travellerInDescription = product.description?.includes('مسافری');

  return (
    <div className="detail">
      <div
        className="detail-gallery"
        onTouchStart={onGalleryTouchStart}
        onTouchEnd={onGalleryTouchEnd}
      >
        <button
          type="button"
          className="detail-photo"
          onClick={onPhotoClick}
          onKeyDown={onPhotoKeyDown}
          aria-label="بزرگ‌نمایی عکس محصول"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo}
              alt={`${product.nameFa} — عطر ${GENDER_LABEL[product.gender]}`}
            />
          ) : (
            <span className="card-placeholder" aria-hidden="true">
              {product.nameEn}
            </span>
          )}
          {product.isNew && <span className="badge">جدید</span>}
          {product.isBestseller && <span className="badge badge-gold">پرفروش</span>}
        </button>
        {photos.length > 1 && (
          <div className="detail-thumbs" role="group" aria-label="عکس‌های محصول">
            {photos.map((src, index) => (
              <button
                key={src}
                type="button"
                className={
                  index === photoIndex ? 'detail-thumb active' : 'detail-thumb'
                }
                onClick={() => setPhotoIndex(index)}
                aria-label={`عکس ${formatNumber(index + 1)} محصول`}
                aria-pressed={index === photoIndex}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={product.nameFa} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="detail-info">
        <p className="card-brand">
          {brandPage ? (
            <Link href={`/brands/${brandPage.slug}`} className="brand-link">
              {product.brand}
            </Link>
          ) : (
            product.brand
          )}{' '}
          · {GENDER_LABEL[product.gender]}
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

        <p className="card-stock">{stockLabel(selected)}</p>
        <p className={discounted ? 'detail-price has-discount' : 'detail-price'}>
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

        <div className="pack-row" role="radiogroup" aria-label="انتخاب نوع پک">
          <button
            type="button"
            role="radio"
            aria-checked={pack === 'REGULAR'}
            className={pack === 'REGULAR' ? 'pack-card active' : 'pack-card'}
            onClick={() => pickPack('REGULAR')}
          >
            <strong>پک معمولی</strong>
            <small>بسته‌بندی عادی فروشگاه، ارسال برای خودتان</small>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={pack === 'GIFT'}
            className={pack === 'GIFT' ? 'pack-card active' : 'pack-card'}
            onClick={() => pickPack('GIFT')}
          >
            <strong>🎁 پک کادویی</strong>
            <small>بسته‌بندی هدیه، بدون فاکتور و قیمت — رایگان</small>
          </button>
        </div>
        {pack === null && priced && inStock && (
          <p className="pack-hint">اول نوع پک را انتخاب کنید</p>
        )}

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
                setQuantity((q) => Math.min(q + 1, 20))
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
            disabled={!priced || !inStock || pack === null}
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
          <img
            src={photo}
            alt={`${product.nameFa} — عطر ${GENDER_LABEL[product.gender]}`}
          />
          <button type="button" className="lightbox-close" aria-label="بستن">
            ×
          </button>
        </div>
      )}
    </div>
  );
}
