'use client';

/**
 * Customer reviews for one product. The list comes from the public
 * reviews endpoint (APPROVED only — moderation happens in the admin
 * panel), and the form posts to the authenticated endpoint; a fresh
 * or edited review goes back to PENDING, so the customer is told it
 * appears after approval. Nothing here renders a rating the API did
 * not return.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  API_URL,
  formatNumber,
  type ProductReviewsData,
  type PublicReview,
} from '@/lib/api';
import { useStore } from '@/lib/store';

type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

interface OwnReview {
  id: string;
  rating: number;
  body: string;
  status: ReviewStatus;
  isVerifiedPurchase: boolean;
}

function Stars({ value, label }: { value: number; label?: string }) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span
      className="review-stars"
      role="img"
      aria-label={label ?? `امتیاز ${formatNumber(value)} از ۵`}
    >
      <span aria-hidden="true">
        {'★'.repeat(filled)}
        <span className="review-stars-off">{'★'.repeat(5 - filled)}</span>
      </span>
    </span>
  );
}

async function reviewsFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as
      | { message?: string | string[] }
      | null;
    const message = Array.isArray(data?.message)
      ? data.message[0]
      : data?.message;
    throw new Error(message ?? 'درخواست انجام نشد');
  }
  return (await res.json()) as T;
}

export default function ProductReviews({ slug }: { slug: string }) {
  const { session, ready } = useStore();
  const [data, setData] = useState<ProductReviewsData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [own, setOwn] = useState<OwnReview | null>(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(
        await reviewsFetch<ProductReviewsData>(
          `/products/${encodeURIComponent(slug)}/reviews`,
        ),
      );
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!ready || !session) {
      setOwn(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const mine = await reviewsFetch<OwnReview | null>(
          `/products/${encodeURIComponent(slug)}/reviews/mine`,
        );
        if (cancelled) return;
        setOwn(mine);
        if (mine) {
          setRating(mine.rating);
          setBody(mine.body);
        }
      } catch {
        // The form simply starts empty when «mine» cannot be read.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, session, slug]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
    if (rating < 1) {
      setFormError('اول امتیازتان را با ستاره‌ها انتخاب کنید.');
      return;
    }
    if (body.trim().length < 3) {
      setFormError('متن نظر باید دست‌کم ۳ نویسه باشد.');
      return;
    }
    setBusy(true);
    try {
      const saved = await reviewsFetch<OwnReview>(
        `/products/${encodeURIComponent(slug)}/reviews`,
        { method: 'POST', body: JSON.stringify({ rating, body: body.trim() }) },
      );
      setOwn(saved);
      setNotice(
        'نظرتان ثبت شد و پس از تأیید مدیریت در همین بخش نمایش داده می‌شود. سپاس از شما.',
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ثبت نظر انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="reviews-section" aria-label="نظرات مشتریان">
      <h2 className="section-title">نظرات مشتریان</h2>

      {loadError && (
        <p className="empty-state">بارگذاری نظرات ممکن نشد؛ کمی بعد دوباره تلاش کنید.</p>
      )}

      {data && data.summary.count > 0 && (
        <div className="reviews-summary">
          <Stars value={data.summary.average} />
          <strong>{formatNumber(data.summary.average)}</strong>
          <span>
            بر اساس {formatNumber(data.summary.count)} دیدگاه تأییدشده
          </span>
        </div>
      )}

      {data && data.summary.count === 0 && (
        <p className="reviews-empty">
          هنوز نظری برای این محصول ثبت نشده است؛ اگر آن را خریده‌اید، اولین
          نفری باشید که تجربه‌اش را می‌نویسد.
        </p>
      )}

      <div className="reviews-list">
        {(data?.items ?? []).map((review: PublicReview) => (
          <article key={review.id} className="review-card">
            <header>
              <strong>{review.authorName}</strong>
              {review.isVerifiedPurchase && (
                <span className="verified-badge">✓ خرید تأییدشده</span>
              )}
              <time dateTime={review.createdAt}>
                {new Date(review.createdAt).toLocaleDateString('fa-IR')}
              </time>
            </header>
            <Stars value={review.rating} />
            <p>{review.body}</p>
          </article>
        ))}
      </div>

      <div className="review-form-box">
        <h3>{own ? 'ویرایش نظر شما' : 'نظر شما درباره‌ی این عطر'}</h3>
        {!ready ? (
          <p className="reviews-empty">در حال بارگذاری…</p>
        ) : !session ? (
          <p className="reviews-empty">
            برای ثبت نظر اول <Link href="/account">وارد حساب کاربری شوید</Link>.
          </p>
        ) : (
          <>
            {own?.status === 'PENDING' && (
              <p className="note-box" role="status">
                نظر شما در انتظار تأیید مدیریت است و هنوز برای دیگران نمایش
                داده نمی‌شود.
              </p>
            )}
            {own?.status === 'REJECTED' && (
              <p className="note-box" role="status">
                نظر قبلی شما تأیید نشد؛ می‌توانید آن را ویرایش و دوباره ثبت
                کنید.
              </p>
            )}
            {own?.status === 'APPROVED' && (
              <p className="note-box" role="status">
                نظر شما تأیید و منتشر شده است؛ ویرایش آن، نظر را دوباره به
                صف بررسی می‌فرستد.
              </p>
            )}
            <form onSubmit={(event) => void submit(event)}>
              <div
                className="star-picker"
                role="radiogroup"
                aria-label="امتیاز شما"
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${formatNumber(value)} ستاره`}
                    className={
                      value <= rating ? 'star-btn active' : 'star-btn'
                    }
                    onClick={() => setRating(value)}
                  >
                    ★
                  </button>
                ))}
                <span className="star-picker-hint">
                  {rating > 0
                    ? `${formatNumber(rating)} از ۵`
                    : 'امتیاز را انتخاب کنید'}
                </span>
              </div>
              <label className="field">
                متن نظر
                <textarea
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={4}
                  maxLength={1000}
                  placeholder="از رایحه، ماندگاری و تجربه‌ی خریدتان بنویسید…"
                />
              </label>
              {formError && (
                <p className="form-error" role="alert">
                  {formError}
                </p>
              )}
              {notice && (
                <p className="form-ok" role="status">
                  {notice}
                </p>
              )}
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy}
              >
                {busy ? 'در حال ثبت…' : own ? 'ثبت ویرایش' : 'ثبت نظر'}
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
