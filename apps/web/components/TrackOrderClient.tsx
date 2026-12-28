'use client';

import { useState, type CSSProperties, type FormEvent } from 'react';
import { API_URL, formatNumber, formatPrice } from '@/lib/api';

type OrderStatus =
  | 'PENDING'
  | 'AWAITING_CARD_PAYMENT'
  | 'PAID'
  | 'CONFIRMED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

interface TrackedOrder {
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  totalToman: number;
  giftAtomizer: boolean;
  items: { nameFa: string; volumeMl: number; quantity: number }[];
}

/** The four customer-facing stages, in order. */
const STAGES: { label: string; statuses: OrderStatus[] }[] = [
  { label: 'در انتظار پرداخت', statuses: ['PENDING', 'AWAITING_CARD_PAYMENT'] },
  { label: 'تأیید شده و آماده‌ی ارسال', statuses: ['PAID', 'CONFIRMED'] },
  { label: 'ارسال شده', statuses: ['SHIPPED'] },
  { label: 'تحویل داده شده', statuses: ['DELIVERED'] },
];

function stageIndexFor(status: OrderStatus): number {
  return STAGES.findIndex((stage) => stage.statuses.includes(status));
}

export default function TrackOrderClient() {
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setOrder(null);
    try {
      const res = await fetch(`${API_URL}/orders/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: orderNumber.trim(),
          email: email.trim(),
          trackingCode: trackingCode.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (TrackedOrder & { message?: string | string[] })
        | null;
      if (!res.ok || !data?.status) {
        const message = Array.isArray(data?.message)
          ? data.message.join('، ')
          : data?.message;
        setError(message ?? 'سفارش با این مشخصات پیدا نشد.');
        return;
      }
      setOrder(data);
    } catch {
      setError('ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  const currentStage = order ? stageIndexFor(order.status) : -1;
  const cancelled = order?.status === 'CANCELLED';

  return (
    <div className="narrow">
      <p className="page-intro">
        شماره‌ی سفارش و کد رهگیری را هنگام ثبت سفارش دریافت کرده‌اید؛ هر
        سه مورد را وارد کنید تا وضعیت سفارش را ببینید.
      </p>
      <form className="form-card" onSubmit={onSubmit}>
        <label className="field">
          شماره‌ی سفارش
          <input
            dir="ltr"
            required
            maxLength={20}
            value={orderNumber}
            onChange={(event) => setOrderNumber(event.target.value)}
            placeholder="MZ-123456"
          />
        </label>
        <label className="field">
          ایمیل
          <input
            type="email"
            dir="ltr"
            required
            maxLength={120}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            placeholder="name@example.com"
          />
        </label>
        <label className="field">
          کد رهگیری
          <input
            dir="ltr"
            required
            maxLength={40}
            value={trackingCode}
            onChange={(event) => setTrackingCode(event.target.value)}
            placeholder="AB3DEF7GHJKM"
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'در حال بررسی…' : 'پیگیری سفارش'}
        </button>
      </form>

      {order && cancelled && (
        <div className="track-result track-cancelled" role="status">
          <h2>این سفارش لغو شده است</h2>
          <p>
            سفارش <strong dir="ltr">{order.orderNumber}</strong> لغو شده و
            پرداختی بابت آن انجام نمی‌شود. اگر پرسشی دارید، از پشتیبانی
            بپرسید.
          </p>
        </div>
      )}

      {order && !cancelled && (
        <div className="track-result" role="status">
          <h2>
            وضعیت سفارش <strong dir="ltr">{order.orderNumber}</strong>
          </h2>
          <div
            className="track-stepper"
            style={
              {
                '--track-progress': `${(currentStage / (STAGES.length - 1)) * 100}%`,
              } as CSSProperties
            }
          >
            <div className="track-line" aria-hidden="true">
              <div className="track-line-fill" />
            </div>
            {STAGES.map((stage, index) => {
              const state =
                index < currentStage
                  ? 'done'
                  : index === currentStage
                    ? 'current'
                    : 'todo';
              return (
                <div key={stage.label} className={`track-step ${state}`}>
                  <span className="track-dot" aria-hidden="true">
                    {state === 'done' ? '✓' : formatNumber(index + 1)}
                  </span>
                  <span className="track-step-label">{stage.label}</span>
                </div>
              );
            })}
          </div>
          <p className="track-current-label" role="status">
            وضعیت فعلی: <strong>{STAGES[currentStage]?.label}</strong>
          </p>
          <div className="track-summary">
            {order.items.map((item, index) => (
              <p key={index} className="summary-row">
                <span>
                  {item.nameFa} · {formatNumber(item.volumeMl)} میل ×{' '}
                  {formatNumber(item.quantity)}
                </span>
              </p>
            ))}
            {order.giftAtomizer && (
              <p className="summary-row gift-text">
                <span>اتومایزر هدیه</span>
                <span>رایگان</span>
              </p>
            )}
            <p className="summary-row summary-total">
              <span>مبلغ سفارش</span>
              <span>{formatPrice(order.totalToman)}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
