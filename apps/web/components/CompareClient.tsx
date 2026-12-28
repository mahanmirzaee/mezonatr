'use client';

import Link from 'next/link';
import { formatPrice, GENDER_LABEL, type Product } from '@/lib/api';
import { useStore } from '@/lib/store';

function priceCell(product: Product, volumeMl: number): string {
  const variant = product.variants.find((v) => v.volumeMl === volumeMl);
  return variant ? formatPrice(variant.priceToman) : '—';
}

function stockCell(product: Product): string {
  if (product.variants.every((v) => v.stockStatus === 'OUT_OF_STOCK')) {
    return 'ناموجود';
  }
  if (product.variants.some((v) => v.stockStatus === 'LOW_STOCK')) {
    return 'رو به اتمام';
  }
  return 'موجود';
}

const ROWS: { label: string; value: (p: Product) => string }[] = [
  { label: 'برند', value: (p) => p.brand },
  { label: 'دسته', value: (p) => GENDER_LABEL[p.gender] },
  { label: 'غلظت', value: (p) => p.concentration ?? '—' },
  { label: 'خانواده‌ی بویایی', value: (p) => p.scentFamily ?? '—' },
  { label: 'فصل مناسب', value: (p) => p.season ?? '—' },
  { label: 'نت‌های آغازین', value: (p) => p.notesTop ?? p.notes ?? '—' },
  { label: 'نت‌های میانی', value: (p) => p.notesHeart ?? '—' },
  { label: 'نت‌های پایانی', value: (p) => p.notesBase ?? '—' },
  { label: 'قیمت حجم ۵۰ میل', value: (p) => priceCell(p, 50) },
  { label: 'قیمت حجم ۱۰۰ میل', value: (p) => priceCell(p, 100) },
  { label: 'موجودی', value: stockCell },
];

export default function CompareClient() {
  const { compare, toggleCompare, ready } = useStore();
  if (!ready) return <p className="empty-state">در حال بارگذاری…</p>;
  if (compare.length === 0) {
    return (
      <div className="empty-state">
        <p>هنوز عطری برای مقایسه انتخاب نکرده‌اید؛ روی دکمه‌ی مقایسه‌ی هر محصول بزنید.</p>
        <Link href="/products" className="btn btn-primary">
          مشاهده‌ی محصولات
        </Link>
      </div>
    );
  }
  return (
    <div className="compare-wrap">
      <table className="compare-table">
        <thead>
          <tr>
            <th scope="col">ویژگی</th>
            {compare.map((product) => (
              <th key={product.slug} scope="col">
                <Link href={`/products/${product.slug}`} className="compare-head">
                  {product.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.imageUrl} alt={product.nameFa} loading="lazy" />
                  )}
                  <span>{product.nameFa}</span>
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => toggleCompare(product)}
                >
                  حذف از مقایسه
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {compare.map((product) => (
                <td key={product.slug}>{row.value(product)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
