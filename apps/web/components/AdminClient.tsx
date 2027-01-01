'use client';

/**
 * Admin panel: order list with status changes, and per-variant price /
 * stock editing. Everything goes through the guarded /admin API with the
 * httpOnly session cookie; this page renders nothing useful for
 * non-admins and the API enforces the role against the database anyway.
 */

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { API_URL, formatNumber, formatPrice, type Product } from '@/lib/api';
import { useStore } from '@/lib/store';
import AuthForm from './AuthForm';

type OrderStatus =
  | 'PENDING'
  | 'AWAITING_CARD_PAYMENT'
  | 'PAID'
  | 'CONFIRMED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: 'در انتظار',
  AWAITING_CARD_PAYMENT: 'در انتظار کارت‌به‌کارت',
  PAID: 'پرداخت‌شده',
  CONFIRMED: 'تأییدشده',
  SHIPPED: 'ارسال‌شده',
  DELIVERED: 'تحویل‌شده',
  CANCELLED: 'لغوشده',
};

/** Mirror of the API's allowed transitions; the server enforces them too. */
const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'SHIPPED', 'CANCELLED'],
  AWAITING_CARD_PAYMENT: ['PAID', 'CONFIRMED', 'CANCELLED'],
  PAID: ['CONFIRMED', 'SHIPPED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

interface AdminOrderItem {
  id: string;
  quantity: number;
  unitPriceToman: number;
  packType: 'REGULAR' | 'GIFT';
  variant: {
    volumeMl: number;
    product: { nameFa: string; slug: string };
  };
}

interface AdminOrder {
  id: string;
  orderNumber?: string;
  createdAt: string;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  paymentMethod: string;
  status: OrderStatus;
  totalToman: number;
  giftAtomizer: boolean;
  isGift: boolean;
  giftRecipientName: string | null;
  giftRecipientPhone: string | null;
  giftRecipientCity: string | null;
  giftRecipientAddress: string | null;
  giftMessage: string | null;
  giftShowSenderName: boolean;
  items: AdminOrderItem[];
}

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(data?.message ?? 'درخواست انجام نشد');
  }
  return (await res.json()) as T;
}

interface AdminOrdersPage {
  items: AdminOrder[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  PENDING: 'در انتظار بررسی',
  APPROVED: 'تأییدشده',
  REJECTED: 'ردشده',
};

interface AdminReview {
  id: string;
  rating: number;
  body: string;
  status: ReviewStatus;
  isVerifiedPurchase: boolean;
  createdAt: string;
  product: { nameFa: string; slug: string };
  user: { name: string | null; email: string | null; phone: string | null };
}

interface AdminReviewsPage {
  items: AdminReview[];
  total: number;
}


interface AdminStats {
  salesTodayToman: number; salesThisMonthToman: number; totalOrders: number;
  pendingOrders: number; averageOrderToman: number;
  last7Days: { date: string; salesToman: number; orders: number }[];
  last30Days: { date: string; salesToman: number; orders: number }[];
  bestsellers: { nameFa: string; quantity: number }[];
  lowStock: { id: string; nameFa: string; volumeMl: number; stock: number }[];
}

interface AdminAnalytics {
  onlineNow: number;
  today: { visitors: number; pageviews: number };
  last7Days: { visitors: number; pageviews: number };
  last30Days: { visitors: number; pageviews: number };
}

/**
 * Real visitor numbers from the shop's own pageview beacons (no
 * third-party analytics, no estimates). «بازدیدکننده» is a distinct
 * browser session; the panel's own pages are never counted. Refreshes
 * once a minute so «آنلاین» stays honest while the panel is open.
 */
function AnalyticsPanel() {
  const [data, setData] = useState<AdminAnalytics | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      adminFetch<AdminAnalytics>('/admin/analytics')
        .then((next) => { if (!cancelled) setData(next); })
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, 60_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, []);
  if (!data) return null;
  const windowCard = (
    label: string,
    window: { visitors: number; pageviews: number },
  ) => (
    <div className="admin-stat">
      <small>{label}</small>
      <strong>{formatNumber(window.visitors)} بازدیدکننده</strong>
      <small>{formatNumber(window.pageviews)} بازدید صفحه</small>
    </div>
  );
  return (
    <section className="admin-report" aria-label="آمار بازدید سایت">
      <div className="admin-stats">
        <div className="admin-stat">
          <small>آنلاین در این لحظه</small>
          <strong>{formatNumber(data.onlineNow)} نفر</strong>
          <small>نشست فعال در ۵ دقیقه‌ی اخیر</small>
        </div>
        {windowCard('امروز', data.today)}
        {windowCard('۷ روز اخیر', data.last7Days)}
        {windowCard('۳۰ روز اخیر', data.last30Days)}
      </div>
      <p className="analytics-note">
        شمارش از زمان راه‌اندازی این بخش شروع شده است؛ آمار، بازدید واقعی
        ثبت‌شده‌ی خود سایت است و بازدیدهای پنل مدیریت در آن شمرده نمی‌شود.
      </p>
    </section>
  );
}

function SalesChart({ days }: { days: AdminStats['last7Days'] }) {
  const max = Math.max(1, ...days.map((d) => d.salesToman));
  return (
    <div className="sales-chart" role="img" aria-label="نمودار فروش روزانه">
      {days.map((d) => (
        <div key={d.date} className="sales-bar-wrap" title={`${new Date(d.date).toLocaleDateString('fa-IR')}: ${formatPrice(d.salesToman)}`}>
          <div className="sales-bar" style={{ height: `${Math.max(3, (d.salesToman / max) * 100)}%` }} />
          <small>{new Date(d.date).toLocaleDateString('fa-IR', { day: 'numeric', month: 'numeric' })}</small>
        </div>
      ))}
    </div>
  );
}

function StatsPanel() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [range, setRange] = useState<7 | 30>(7);
  useEffect(() => { adminFetch<AdminStats>('/admin/stats').then(setStats).catch(() => setStats(null)); }, []);
  if (!stats) return null;
  return (
    <section className="admin-report" aria-label="گزارش فروش">
      <div className="admin-stats">
        <div className="admin-stat"><small>فروش امروز</small><strong>{formatPrice(stats.salesTodayToman)}</strong></div>
        <div className="admin-stat"><small>فروش ۷ روز اخیر</small><strong>{formatPrice(stats.last7Days.reduce((sum, day) => sum + day.salesToman, 0))}</strong></div>
        <div className="admin-stat"><small>فروش این ماه</small><strong>{formatPrice(stats.salesThisMonthToman)}</strong></div>
        <div className="admin-stat"><small>همه‌ی سفارش‌ها</small><strong>{formatNumber(stats.totalOrders)}</strong></div>
        <div className="admin-stat"><small>در انتظار</small><strong>{formatNumber(stats.pendingOrders)}</strong></div>
        <div className="admin-stat"><small>میانگین مبلغ سفارش</small><strong>{formatPrice(stats.averageOrderToman)}</strong></div>
      </div>
      <div className="admin-report-grid">
        <div className="admin-report-card">
          <header><h3>فروش روزانه</h3>
            <div>
              <button type="button" className={`btn btn-small ${range === 7 ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setRange(7)}>۷ روز</button>
              <button type="button" className={`btn btn-small ${range === 30 ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setRange(30)}>۳۰ روز</button>
            </div>
          </header>
          <SalesChart days={range === 7 ? stats.last7Days : stats.last30Days} />
        </div>
        <div className="admin-report-card">
          <h3>پرفروش‌ترین محصولات</h3>
          {stats.bestsellers.length === 0 ? <p className="empty-state">هنوز فروشی ثبت نشده است.</p> : (
            <ol className="admin-rank-list">{stats.bestsellers.map((b) => (
              <li key={b.nameFa}><span>{b.nameFa}</span><strong>{formatNumber(b.quantity)} عدد</strong></li>))}
            </ol>)}
        </div>
        <div className="admin-report-card">
          <h3>هشدار موجودی</h3>
          {stats.lowStock.length === 0 ? <p className="empty-state">موجودی همه‌ی مدل‌ها مناسب است.</p> : (
            <ul className="admin-rank-list">{stats.lowStock.map((v) => (
              <li key={v.id}><span>{v.nameFa} · {formatNumber(v.volumeMl)} میل</span>
              <strong className={v.stock === 0 ? 'stock-out' : 'stock-low'}>{v.stock === 0 ? 'ناموجود' : `${formatNumber(v.stock)} عدد`}</strong></li>))}
            </ul>)}
        </div>
      </div>
    </section>
  );
}

function OrdersTab() {
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const load = useCallback(async () => {
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (search.trim()) query.set('search', search.trim());
      if (statusFilter) query.set('status', statusFilter);
      if (cityFilter.trim()) query.set('city', cityFilter.trim());
      if (fromDate) query.set('from', new Date(`${fromDate}T00:00:00`).toISOString());
      if (toDate) query.set('to', new Date(`${toDate}T23:59:59`).toISOString());
      const data = await adminFetch<AdminOrdersPage>(`/admin/orders?${query.toString()}`);
      setOrders(data.items); setTotal(data.total); setTotalPages(data.totalPages); setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری سفارش‌ها');
    }
  }, [page, search, statusFilter, cityFilter, fromDate, toDate]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), search ? 350 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  async function changeStatus(order: AdminOrder, status: OrderStatus) {
    setNotice(null);
    try {
      await adminFetch(`/admin/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setOrders((prev) => prev?.map((o) => (o.id === order.id ? { ...o, status } : o)) ?? prev);
      setNotice('وضعیت سفارش به‌روز شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت انجام نشد');
    }
  }

  async function exportCsv() {
    try {
      const all: AdminOrder[] = [];
      let current = 1; let pages = 1;
      do {
        const query = new URLSearchParams({ page: String(current), pageSize: '100' });
        if (search.trim()) query.set('search', search.trim());
        if (statusFilter) query.set('status', statusFilter);
        if (cityFilter.trim()) query.set('city', cityFilter.trim());
        if (fromDate) query.set('from', new Date(`${fromDate}T00:00:00`).toISOString());
        if (toDate) query.set('to', new Date(`${toDate}T23:59:59`).toISOString());
        const data = await adminFetch<AdminOrdersPage>(`/admin/orders?${query.toString()}`);
        all.push(...data.items); pages = data.totalPages; current += 1;
      } while (current <= pages);
      const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
      const rows = [['تاریخ','شماره سفارش','مشتری','موبایل','شهر','آدرس','اقلام','مبلغ (تومان)','وضعیت'].join(',')];
      for (const o of all) rows.push([
        new Date(o.createdAt).toLocaleDateString('fa-IR'), o.orderNumber ?? o.id, o.customerName, o.phone, o.city, o.address,
        o.items.map((i) => `${i.variant.product.nameFa} ${i.variant.volumeMl} میل × ${i.quantity}`).join(' + '),
        o.totalToman, STATUS_LABEL[o.status],
      ].map(esc).join(','));
      const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'mezonatr-orders.csv'; a.click();
      URL.revokeObjectURL(url);
    } catch { setError('خروجی گرفتن انجام نشد'); }
  }

  if (!orders && !error) return <p className="empty-state">در حال بارگذاری سفارش‌ها…</p>;

  return (
    <div>
      <AnalyticsPanel />
      <StatsPanel />
      <div className="admin-controls">
        <label className="field">
          جست‌وجوی سفارش
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="نام مشتری، موبایل، شهر یا شناسه‌ی سفارش…"
          />
        </label>
        <label className="field">
          وضعیت
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">همه‌ی وضعیت‌ها</option>
            {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">شهر
          <input value={cityFilter} onChange={(e) => { setCityFilter(e.target.value); setPage(1); }} placeholder="تهران…" />
        </label>
        <label className="field">از تاریخ
          <input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} />
        </label>
        <label className="field">تا تاریخ
          <input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} />
        </label>
        <button type="button" className="btn btn-primary" onClick={() => void exportCsv()}>خروجی اکسل (CSV)</button>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p className="note-box" role="status">{notice}</p>}
      {orders && orders.length === 0 && (
        <p className="empty-state">
          {search || statusFilter
            ? 'سفارشی با این جست‌وجو پیدا نشد.'
            : 'هنوز سفارشی ثبت نشده است.'}
        </p>
      )}

      <div className="admin-order-cards">
        {(orders ?? []).map((order) => (
          <article key={order.id} className="admin-order-card">
            <header>
              <span className={`status-pill status-${order.status.toLowerCase()}`}>{STATUS_LABEL[order.status]}</span>
              <time>{new Date(order.createdAt).toLocaleDateString('fa-IR')}</time>
            </header>
            <p><strong>{order.customerName}</strong>{order.isGift ? ' 🎁 هدیه' : ''} · <span dir="ltr">{order.phone}</span></p>
            <p>{order.city} — {order.address}</p>
            {order.isGift && <p className="gift-block">گیرنده: {order.giftRecipientName ?? '—'} · {order.giftRecipientCity} — {order.giftRecipientAddress}</p>}
            <ul>{order.items.map((item) => (
              <li key={item.id}>{item.variant.product.nameFa} · {formatNumber(item.variant.volumeMl)} میل × {formatNumber(item.quantity)}{item.packType === 'GIFT' ? ' 🎁' : ''}</li>))}
            </ul>
            {order.giftAtomizer && <p><small>اتومایزر هدیه دارد</small></p>}
            <p className="my-order-total">مبلغ: <strong>{formatPrice(order.totalToman)}</strong></p>
            <label className="field">تغییر وضعیت
              <select className="status-select" value={order.status} aria-label="وضعیت سفارش"
                onChange={(event) => void changeStatus(order, event.target.value as OrderStatus)}>
                {[order.status, ...ALLOWED_TRANSITIONS[order.status]].map((status) => (
                  <option key={status} value={status}>{STATUS_LABEL[status]}</option>))}
              </select>
            </label>
          </article>
        ))}
      </div>
      <div className="admin-table-wrap admin-orders-table">
        <table className="admin-table">
          <thead>
            <tr>
              <th>تاریخ</th>
              <th>مشتری</th>
              <th>اقلام</th>
              <th>مبلغ</th>
              <th>وضعیت</th>
            </tr>
          </thead>
          <tbody>
            {(orders ?? []).map((order) => (
              <tr key={order.id}>
                <td>
                  {new Date(order.createdAt).toLocaleDateString('fa-IR')}
                  <br />
                  <small>{order.city}</small>
                </td>
                <td>
                  {order.customerName}
                  {order.isGift && <span className="gift-badge">🎁 هدیه</span>}
                  <br />
                  <span dir="ltr">{order.phone}</span>
                  <br />
                  <small>{order.address}</small>
                  {order.isGift && (
                    <div className="gift-block">
                      <strong>پک هدیه — بدون فاکتور و قیمت</strong>
                      <br />
                      گیرنده: {order.giftRecipientName ?? '—'}
                      <br />
                      <span dir="ltr">{order.giftRecipientPhone ?? ''}</span>
                      <br />
                      {order.giftRecipientCity} — {order.giftRecipientAddress}
                      {order.giftMessage && (
                        <>
                          <br />
                          پیام کارت: {order.giftMessage}
                        </>
                      )}
                      <br />
                      {order.giftShowSenderName
                        ? `فرستنده روی کارت: ${order.customerName}`
                        : 'فرستنده: ناشناس (نام خریدار روی کارت و بسته نوشته نشود)'}
                    </div>
                  )}
                </td>
                <td>
                  {order.items.map((item) => (
                    <div key={item.id}>
                      {item.variant.product.nameFa} · {formatNumber(item.variant.volumeMl)} میل × {formatNumber(item.quantity)}{' '}
                      {item.packType === 'GIFT' ? (
                        <span className="pack-badge pack-badge-gift">🎁 پک کادویی</span>
                      ) : (
                        <span className="pack-badge">پک معمولی</span>
                      )}
                    </div>
                  ))}
                  {order.giftAtomizer && <small>اتومایزر هدیه دارد</small>}
                </td>
                <td>{formatPrice(order.totalToman)}</td>
                <td>
                  <span className={`status-pill status-${order.status.toLowerCase()}`}>{STATUS_LABEL[order.status]}</span>
                  <select
                    className="status-select"
                    value={order.status}
                    onChange={(event) =>
                      void changeStatus(order, event.target.value as OrderStatus)
                    }
                    aria-label="وضعیت سفارش"
                  >
                    {[order.status, ...ALLOWED_TRANSITIONS[order.status]].map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABEL[status]}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="admin-pagination">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          disabled={page <= 1}
          onClick={() => setPage((current) => Math.max(1, current - 1))}
        >
          صفحه‌ی قبل
        </button>
        <span>
          صفحه‌ی {formatNumber(page)} از {formatNumber(totalPages)} ·{' '}
          {formatNumber(total)} سفارش
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          disabled={page >= totalPages}
          onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
        >
          صفحه‌ی بعد
        </button>
      </div>
    </div>
  );
}

/** Persian/Arabic digits and thousand separators → plain ASCII digits. */
function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[,٬\s]/g, '');
}

/** Client mirror of the API's rounding (preview only; the server is the truth). */
function previewEffective(priceToman: number, percent: number): number {
  if (percent <= 0) return priceToman;
  return Math.round((priceToman * (1 - percent / 100)) / 1000) * 1000;
}

/**
 * Per-product «درصد تخفیف» editor, shown once per product (rowSpan over
 * its variant rows). Stores only the percent; the API derives the
 * effective prices from it everywhere, and the preview below mirrors
 * that math so the admin sees exactly what customers will pay.
 */
function DiscountCell({ product, onSaved }: { product: Product; onSaved: () => void }) {
  const [percent, setPercent] = useState(product.discountPercent.toString());
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = Number(normalizeDigits(percent));
  const valid = percent.trim() !== '' && Number.isInteger(parsed) && parsed >= 0 && parsed <= 90;
  const previewPercent = valid ? parsed : 0;

  async function save() {
    setError(null);
    if (!valid) {
      setError('درصد تخفیف باید عددی صحیح بین ۰ تا ۹۰ باشد.');
      return;
    }
    setBusy(true);
    setSaved(false);
    try {
      await adminFetch(`/admin/products/${product.id}/discount`, {
        method: 'PATCH',
        body: JSON.stringify({ discountPercent: parsed }),
      });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="discount-cell">
      <span className="discount-input-row">
        <input
          dir="ltr"
          inputMode="numeric"
          value={percent}
          onChange={(event) => setPercent(event.target.value)}
          aria-label="درصد تخفیف"
        />
        <span>٪</span>
        <button type="button" className="btn btn-ghost" onClick={() => void save()} disabled={busy}>
          {busy ? '…' : 'ثبت'}
        </button>
      </span>
      {previewPercent > 0 &&
        [...product.variants]
          .sort((a, b) => a.volumeMl - b.volumeMl)
          .map((variant) =>
            variant.priceToman !== null ? (
              <small key={variant.id} className="discount-preview">
                {formatNumber(variant.volumeMl)} میل: {formatPrice(variant.priceToman)} ←{' '}
                {formatPrice(previewEffective(variant.priceToman, previewPercent))}
              </small>
            ) : null,
          )}
      {previewPercent === 0 && product.discountPercent > 0 && (
        <small className="discount-preview">با صفر، تخفیف حذف می‌شود</small>
      )}
      {saved && <small className="gift-text"> ذخیره شد ✓</small>}
      {error && <small className="form-error"> {error}</small>}
    </div>
  );
}

/**
 * The manual «ناموجود» switch, once per product (rowSpan over its
 * variant rows). While on, the storefront shows every variant as
 * ناموجود and checkout rejects the product — the stored stock counts
 * are untouched, so unticking restores availability exactly.
 */
function OutOfStockCell({ product, onSaved }: { product: Product; onSaved: () => void }) {
  const [flag, setFlag] = useState(product.manualOutOfStock ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(next: boolean) {
    setFlag(next);
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/admin/products/${product.id}/out-of-stock`, {
        method: 'PATCH',
        body: JSON.stringify({ manualOutOfStock: next }),
      });
      onSaved();
    } catch (err) {
      setFlag(!next);
      setError(err instanceof Error ? err.message : 'ذخیره انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="oos-cell">
      <label className="oos-toggle">
        <input
          type="checkbox"
          checked={flag}
          disabled={busy}
          onChange={(event) => void toggle(event.target.checked)}
        />
        ناموجود
      </label>
      {flag && <small className="stock-out">در سایت ناموجود است</small>}
      {error && <small className="form-error"> {error}</small>}
    </div>
  );
}

function VariantRow({ product, variantId, volumeMl, priceToman, stock, onSaved, discountCell, discountRowSpan, outOfStockCell, outOfStockRowSpan }: {
  product: Product;
  variantId: string;
  volumeMl: number;
  priceToman: number | null;
  stock: number;
  onSaved: () => void;
  /** Rendered once per product, spanning its variant rows. */
  discountCell?: ReactNode;
  discountRowSpan?: number;
  outOfStockCell?: ReactNode;
  outOfStockRowSpan?: number;
}) {
  const [price, setPrice] = useState(priceToman?.toString() ?? '');
  const [stockValue, setStockValue] = useState(stock.toString());
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    // Accept Persian/Arabic digits and thousand separators (۳٬۱۹۹٬۰۰۰).
    const normalize = (value: string) =>
      value
        .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[,٬\s]/g, '');
    const stockText = normalize(stockValue);
    if (stockText === '') {
      setError('موجودی را وارد کنید؛ خالی‌گذاشتن آن موجودی را صفر نمی‌کند.');
      return;
    }
    const stockNumber = Number(stockText);
    if (!Number.isInteger(stockNumber) || stockNumber < 0) {
      setError('موجودی باید یک عدد صحیحِ صفر یا بیشتر باشد.');
      return;
    }
    const priceText = normalize(price);
    let priceNumber: number | null = null;
    if (priceText !== '') {
      priceNumber = Number(priceText);
      if (!Number.isInteger(priceNumber) || priceNumber <= 0) {
        setError('قیمت باید عددی بیشتر از صفر باشد؛ برای «قیمت به‌زودی» آن را خالی کنید.');
        return;
      }
    }
    setBusy(true);
    setSaved(false);
    try {
      await adminFetch(`/admin/variants/${variantId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          // Empty price truly clears it to «قیمت به‌زودی» (null).
          priceToman: priceNumber,
          stock: stockNumber,
        }),
      });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr>
      <td>
        {product.nameFa}
        <br />
        <small>{product.brand}</small>
      </td>
      <td>{formatNumber(volumeMl)} میل</td>
      <td>
        <input
          dir="ltr"
          inputMode="numeric"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          placeholder="قیمت به‌زودی"
          aria-label="قیمت به تومان"
        />
      </td>
      <td>
        <input
          dir="ltr"
          inputMode="numeric"
          value={stockValue}
          onChange={(event) => setStockValue(event.target.value)}
          aria-label="موجودی"
        />
      </td>
      <td>
        <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
          {busy ? 'در حال ذخیره…' : 'ذخیره'}
        </button>
        {saved && <small className="gift-text"> ذخیره شد ✓</small>}
        {error && <small className="form-error"> {error}</small>}
      </td>
      {discountCell !== undefined && <td rowSpan={discountRowSpan}>{discountCell}</td>}
      {outOfStockCell !== undefined && <td rowSpan={outOfStockRowSpan}>{outOfStockCell}</td>}
    </tr>
  );
}

function ProductsTab() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [closedBrands, setClosedBrands] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(async () => {
    try {
      // Admin endpoint: exact stock lives here, not on the public API.
      setProducts(await adminFetch<Product[]>('/admin/products'));
    } catch {
      setError('ارتباط با سرور محصولات برقرار نشد.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!products) return <p className="empty-state">در حال بارگذاری محصولات…</p>;

  const term = search.trim();
  const visible = products.filter(
    (p) =>
      !term ||
      p.nameFa.includes(term) ||
      p.nameEn.toLowerCase().includes(term.toLowerCase()) ||
      p.brand.includes(term),
  );

  // Group by brand, in the catalog's own order (bestsellers first, as
  // the API returns them): one collapsible section per house, each
  // product keeping its 50/100 ml rows together.
  const groups: { brand: string; items: Product[] }[] = [];
  for (const product of visible) {
    const group = groups.find((g) => g.brand === product.brand);
    if (group) group.items.push(product);
    else groups.push({ brand: product.brand, items: [product] });
  }

  function toggleBrand(brand: string) {
    setClosedBrands((prev) => {
      const next = new Set(prev);
      if (next.has(brand)) next.delete(brand);
      else next.add(brand);
      return next;
    });
  }

  return (
    <div>
      <label className="field">
        جست‌وجوی محصول
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="نام عطر یا برند…" />
      </label>
      {groups.length === 0 && (
        <p className="empty-state">محصولی با این جست‌وجو پیدا نشد.</p>
      )}
      {groups.map(({ brand, items }) => {
        // While searching, every matching group stays open — a closed
        // group would hide the very product being searched for.
        const closed = !term && closedBrands.has(brand);
        return (
          <section key={brand} className="admin-brand-group">
            <button
              type="button"
              className="admin-brand-group-head"
              aria-expanded={!closed}
              onClick={() => toggleBrand(brand)}
            >
              <span>{brand}</span>
              <small>
                {formatNumber(items.length)} محصول · {closed ? 'باز کردن ▾' : 'بستن ▴'}
              </small>
            </button>
            {!closed && (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>محصول</th>
                      <th>حجم</th>
                      <th>قیمت (تومان)</th>
                      <th>موجودی</th>
                      <th></th>
                      <th>درصد تخفیف</th>
                      <th>ناموجود</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.flatMap((product) =>
                      [...product.variants]
                        .sort((a, b) => a.volumeMl - b.volumeMl)
                        .map((variant, index) => (
                          <VariantRow
                            key={variant.id}
                            product={product}
                            variantId={variant.id}
                            volumeMl={variant.volumeMl}
                            priceToman={variant.priceToman}
                            stock={variant.stock ?? 0}
                            onSaved={() => void load()}
                            discountCell={
                              index === 0 ? (
                                <DiscountCell product={product} onSaved={() => void load()} />
                              ) : undefined
                            }
                            discountRowSpan={product.variants.length}
                            outOfStockCell={
                              index === 0 ? (
                                <OutOfStockCell product={product} onSaved={() => void load()} />
                              ) : undefined
                            }
                            outOfStockRowSpan={product.variants.length}
                          />
                        )),
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ReviewsTab() {
  const [reviews, setReviews] = useState<AdminReview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('PENDING');

  const load = useCallback(async () => {
    try {
      const query = statusFilter ? `?status=${statusFilter}` : '';
      const data = await adminFetch<AdminReviewsPage>(`/admin/reviews${query}`);
      setReviews(data.items);
      setTotal(data.total);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری نظرها');
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(review: AdminReview, status: ReviewStatus) {
    setNotice(null);
    try {
      await adminFetch(`/admin/reviews/${review.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(
        status === 'APPROVED'
          ? 'نظر تأیید شد و حالا در صفحه‌ی محصول نمایش داده می‌شود.'
          : status === 'REJECTED'
            ? 'نظر رد شد و نمایش داده نمی‌شود.'
            : 'نظر به صف بررسی برگشت.',
      );
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت نظر انجام نشد');
    }
  }

  if (!reviews && !error) {
    return <p className="empty-state">در حال بارگذاری نظرها…</p>;
  }

  return (
    <div>
      <div className="admin-controls">
        <label className="field">
          وضعیت نظرها
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="PENDING">در انتظار بررسی</option>
            <option value="APPROVED">تأییدشده</option>
            <option value="REJECTED">ردشده</option>
            <option value="">همه</option>
          </select>
        </label>
        <p className="admin-review-total">
          {formatNumber(total)} نظر در این نما
        </p>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="note-box" role="status">
          {notice}
        </p>
      )}
      {reviews && reviews.length === 0 && (
        <p className="empty-state">نظری در این وضعیت نیست.</p>
      )}
      <div className="admin-review-list">
        {(reviews ?? []).map((review) => (
          <article key={review.id} className="admin-review-card">
            <header>
              <strong>{review.product.nameFa}</strong>
              <span className="review-stars" aria-label={`امتیاز ${formatNumber(review.rating)} از ۵`}>
                {'★'.repeat(review.rating)}
                <span className="review-stars-off">
                  {'★'.repeat(5 - review.rating)}
                </span>
              </span>
              <span className={`status-pill status-${review.status.toLowerCase()}`}>
                {REVIEW_STATUS_LABEL[review.status]}
              </span>
            </header>
            <p>{review.body}</p>
            <footer>
              <span>
                {review.user.name ?? 'بدون نام'}
                {review.user.phone ? (
                  <>
                    {' · '}
                    <span dir="ltr">{review.user.phone}</span>
                  </>
                ) : review.user.email ? (
                  <>
                    {' · '}
                    <span dir="ltr">{review.user.email}</span>
                  </>
                ) : null}
              </span>
              {review.isVerifiedPurchase && (
                <span className="verified-badge">✓ خرید تأییدشده</span>
              )}
              <time dateTime={review.createdAt}>
                {new Date(review.createdAt).toLocaleDateString('fa-IR')}
              </time>
            </footer>
            <div className="admin-review-actions">
              {review.status !== 'APPROVED' && (
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  onClick={() => void setStatus(review, 'APPROVED')}
                >
                  تأیید و انتشار
                </button>
              )}
              {review.status !== 'REJECTED' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => void setStatus(review, 'REJECTED')}
                >
                  رد کردن
                </button>
              )}
              {review.status !== 'PENDING' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => void setStatus(review, 'PENDING')}
                >
                  بازگشت به صف بررسی
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

interface AdminDiscountCode {
  id: string;
  code: string;
  type: 'PERCENT' | 'FIXED';
  value: number;
  minOrderToman: number | null;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
}

function CouponsTab() {
  const [codes, setCodes] = useState<AdminDiscountCode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [type, setType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [value, setValue] = useState('');
  const [minOrder, setMinOrder] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setCodes(await adminFetch<AdminDiscountCode[]>('/admin/discount-codes'));
    } catch {
      setError('ارتباط با سرور کدهای تخفیف برقرار نشد.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const parsedValue = Number(normalizeDigits(value));
    const parsedMin = minOrder.trim() ? Number(normalizeDigits(minOrder)) : null;
    const parsedMax = maxUses.trim() ? Number(normalizeDigits(maxUses)) : null;
    if (!code.trim()) {
      setError('کد تخفیف را وارد کنید.');
      return;
    }
    if (!Number.isInteger(parsedValue) || parsedValue < 1) {
      setError(type === 'PERCENT' ? 'درصد تخفیف را وارد کنید.' : 'مبلغ تخفیف را وارد کنید.');
      return;
    }
    if (type === 'PERCENT' && parsedValue > 90) {
      setError('درصد تخفیف نمی‌تواند بیشتر از ۹۰ باشد.');
      return;
    }
    if (type === 'FIXED' && parsedValue < 1000) {
      setError('مبلغ تخفیف ثابت باید دست‌کم ۱٬۰۰۰ تومان باشد.');
      return;
    }
    if (parsedMin !== null && (!Number.isInteger(parsedMin) || parsedMin < 1)) {
      setError('حداقل مبلغ سفارش معتبر نیست.');
      return;
    }
    if (parsedMax !== null && (!Number.isInteger(parsedMax) || parsedMax < 1)) {
      setError('سقف استفاده معتبر نیست.');
      return;
    }
    setBusy(true);
    try {
      await adminFetch('/admin/discount-codes', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          type,
          value: parsedValue,
          minOrderToman: parsedMin,
          maxUses: parsedMax,
          expiresAt: expires
            ? new Date(`${expires}T23:59:59`).toISOString()
            : null,
        }),
      });
      setNotice('کد تخفیف ساخته شد و از همین حالا در تسویه‌حساب کار می‌کند.');
      setCode('');
      setValue('');
      setMinOrder('');
      setMaxUses('');
      setExpires('');
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ساخت کد تخفیف انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(row: AdminDiscountCode) {
    setError(null);
    try {
      await adminFetch(`/admin/discount-codes/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !row.isActive }),
      });
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت کد انجام نشد');
    }
  }

  async function remove(row: AdminDiscountCode) {
    if (!window.confirm(`کد «${row.code}» حذف شود؟ سابقه‌ی سفارش‌های قبلی دست‌نخورده می‌ماند.`)) {
      return;
    }
    setError(null);
    try {
      await adminFetch(`/admin/discount-codes/${row.id}`, { method: 'DELETE' });
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف کد انجام نشد');
    }
  }

  return (
    <div>
      <form className="admin-controls coupon-form" onSubmit={(event) => void create(event)}>
        <label className="field">
          کد تخفیف
          <input
            dir="ltr"
            maxLength={40}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="OFF10"
          />
        </label>
        <label className="field">
          نوع
          <select value={type} onChange={(event) => setType(event.target.value as 'PERCENT' | 'FIXED')}>
            <option value="PERCENT">درصدی</option>
            <option value="FIXED">مبلغ ثابت (تومان)</option>
          </select>
        </label>
        <label className="field">
          {type === 'PERCENT' ? 'درصد (۱ تا ۹۰)' : 'مبلغ (تومان)'}
          <input
            dir="ltr"
            inputMode="numeric"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={type === 'PERCENT' ? '10' : '500000'}
          />
        </label>
        <label className="field">
          حداقل مبلغ سفارش (اختیاری)
          <input
            dir="ltr"
            inputMode="numeric"
            value={minOrder}
            onChange={(event) => setMinOrder(event.target.value)}
            placeholder="بدون حداقل"
          />
        </label>
        <label className="field">
          سقف استفاده (اختیاری)
          <input
            dir="ltr"
            inputMode="numeric"
            value={maxUses}
            onChange={(event) => setMaxUses(event.target.value)}
            placeholder="نامحدود"
          />
        </label>
        <label className="field">
          تاریخ انقضا (اختیاری)
          <input
            type="date"
            value={expires}
            onChange={(event) => setExpires(event.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'در حال ساخت…' : 'ساخت کد تخفیف'}
        </button>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="note-box" role="status">
          {notice}
        </p>
      )}
      {!codes && !error && <p className="empty-state">در حال بارگذاری کدها…</p>}
      {codes && codes.length === 0 && (
        <p className="empty-state">هنوز کد تخفیفی ساخته نشده است.</p>
      )}
      {codes && codes.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>کد</th>
                <th>مقدار</th>
                <th>حداقل سفارش</th>
                <th>استفاده</th>
                <th>انقضا</th>
                <th>وضعیت</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {codes.map((row) => (
                <tr key={row.id}>
                  <td dir="ltr">{row.code}</td>
                  <td>
                    {row.type === 'PERCENT'
                      ? `${formatNumber(row.value)}٪`
                      : formatPrice(row.value)}
                  </td>
                  <td>{row.minOrderToman ? formatPrice(row.minOrderToman) : '—'}</td>
                  <td>
                    {formatNumber(row.usedCount)}
                    {row.maxUses ? ` از ${formatNumber(row.maxUses)}` : ' (نامحدود)'}
                  </td>
                  <td>
                    {row.expiresAt
                      ? new Date(row.expiresAt).toLocaleDateString('fa-IR')
                      : '—'}
                  </td>
                  <td>
                    <span className={`status-pill ${row.isActive ? 'status-confirmed' : 'status-cancelled'}`}>
                      {row.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td>
                    <span className="coupon-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        onClick={() => void toggleActive(row)}
                      >
                        {row.isActive ? 'غیرفعال‌کردن' : 'فعال‌کردن'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        onClick={() => void remove(row)}
                      >
                        حذف
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface AdminCustomer {
  key: string;
  name: string;
  phone: string;
  email: string | null;
  ordersCount: number;
  totalSpentToman: number;
  lastOrderAt: string;
}

function CustomersTab() {
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<AdminCustomer[]>('/admin/customers')
      .then(setCustomers)
      .catch(() => setError('ارتباط با سرور مشتری‌ها برقرار نشد.'));
  }, []);

  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!customers) return <p className="empty-state">در حال بارگذاری مشتری‌ها…</p>;
  if (customers.length === 0) {
    return <p className="empty-state">هنوز مشتری‌ای سفارش ثبت نکرده است.</p>;
  }

  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>مشتری</th>
            <th>تماس</th>
            <th>سفارش‌ها</th>
            <th>مجموع خرید</th>
            <th>آخرین سفارش</th>
          </tr>
        </thead>
        <tbody>
          {customers.map((customer) => (
            <tr key={customer.key}>
              <td>{customer.name}</td>
              <td>
                <span dir="ltr">{customer.phone}</span>
                {customer.email && (
                  <>
                    <br />
                    <small dir="ltr">{customer.email}</small>
                  </>
                )}
              </td>
              <td>{formatNumber(customer.ordersCount)}</td>
              <td>{formatPrice(customer.totalSpentToman)}</td>
              <td>{new Date(customer.lastOrderAt).toLocaleDateString('fa-IR')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type AdminTab = 'orders' | 'products' | 'coupons' | 'customers' | 'reviews';

export default function AdminClient() {
  const { session, ready } = useStore();
  const [tab, setTab] = useState<AdminTab>('orders');

  if (!ready) return <p className="empty-state">در حال بارگذاری…</p>;

  if (!session) {
    return (
      <div className="narrow">
        <p className="page-intro">برای ورود به پنل مدیریت، اول با حساب مدیر وارد شوید.</p>
        <AuthForm />
      </div>
    );
  }

  if (session.user.role !== 'ADMIN') {
    return (
      <p className="empty-state" role="alert">
        حساب شما دسترسی مدیریت ندارد.
      </p>
    );
  }

  return (
    <div className="admin-shell">
      <div className="admin-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-mark.png" alt="" width={64} height={52} />
        <div>
          <strong>پنل مدیریت مزون عطر</strong>
          <small className="latin-display">MAISON DE PARFUM</small>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="بخش‌های مدیریت">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'orders'}
          className={tab === 'orders' ? 'tab active' : 'tab'}
          onClick={() => setTab('orders')}
        >
          سفارش‌ها
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'products'}
          className={tab === 'products' ? 'tab active' : 'tab'}
          onClick={() => setTab('products')}
        >
          قیمت و موجودی
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'coupons'}
          className={tab === 'coupons' ? 'tab active' : 'tab'}
          onClick={() => setTab('coupons')}
        >
          کدهای تخفیف
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'customers'}
          className={tab === 'customers' ? 'tab active' : 'tab'}
          onClick={() => setTab('customers')}
        >
          مشتری‌ها
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'reviews'}
          className={tab === 'reviews' ? 'tab active' : 'tab'}
          onClick={() => setTab('reviews')}
        >
          نظرات مشتریان
        </button>
      </div>
      {tab === 'orders' ? (
        <OrdersTab />
      ) : tab === 'products' ? (
        <ProductsTab />
      ) : tab === 'coupons' ? (
        <CouponsTab />
      ) : tab === 'customers' ? (
        <CustomersTab />
      ) : (
        <ReviewsTab />
      )}
    </div>
  );
}
