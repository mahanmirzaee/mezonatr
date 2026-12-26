'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  fetchProducts,
  type Gender,
  type Product,
} from '@/lib/api';
import ProductCard from './ProductCard';

interface Answers {
  gender?: Gender;
  scentFamily?: string;
  season?: string;
  mood?: string;
}

const QUESTIONS: {
  key: keyof Answers;
  title: string;
  options: { label: string; value: string }[];
}[] = [
  {
    key: 'gender',
    title: 'عطر برای چه کسی است؟',
    options: [
      { label: 'مردانه', value: 'MEN' },
      { label: 'زنانه', value: 'WOMEN' },
      { label: 'یونیسکس، برای همه', value: 'UNISEX' },
    ],
  },
  {
    key: 'scentFamily',
    title: 'کدام خانواده‌ی بویایی را بیشتر دوست دارید؟',
    options: [
      { label: 'چوبی و گرم', value: 'چوبی' },
      { label: 'گلی و لطیف', value: 'گلی' },
      { label: 'مرکباتی و تازه', value: 'مرکباتی' },
      { label: 'شرقی و شیرین', value: 'شرقی' },
      { label: 'ادویه‌ای و خاص', value: 'ادویه‌ای' },
    ],
  },
  {
    key: 'season',
    title: 'بیشتر در کدام فصل استفاده می‌کنید؟',
    options: [
      { label: 'بهار', value: 'بهار' },
      { label: 'تابستان', value: 'تابستان' },
      { label: 'پاییز', value: 'پاییز' },
      { label: 'زمستان', value: 'زمستان' },
      { label: 'همه‌ی فصل‌ها', value: 'چهار فصل' },
    ],
  },
  {
    key: 'mood',
    title: 'دوست دارید عطرتان چه حسی بدهد؟',
    options: [
      { label: 'تازه و پرانرژی', value: 'تازه' },
      { label: 'گرم و جذاب', value: 'گرم' },
      { label: 'لطیف و رمانتیک', value: 'لطیف' },
      { label: 'خاص و متفاوت', value: 'خاص' },
    ],
  },
];

export default function FinderClient() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [results, setResults] = useState<Product[] | null>(null);
  const [ok, setOk] = useState(true);
  const [busy, setBusy] = useState(false);

  async function finish(finalAnswers: Answers) {
    setBusy(true);
    const { products, ok: answered } = await fetchProducts({
      gender: finalAnswers.gender,
      scentFamily: finalAnswers.scentFamily,
      season: finalAnswers.season === 'چهار فصل' ? undefined : finalAnswers.season,
      search: finalAnswers.mood,
      sort: 'bestseller',
    });
    // Mood is a soft hint: if it empties the list, retry without it.
    if (answered && products.length === 0 && finalAnswers.mood) {
      const retry = await fetchProducts({
        gender: finalAnswers.gender,
        scentFamily: finalAnswers.scentFamily,
        season: finalAnswers.season === 'چهار فصل' ? undefined : finalAnswers.season,
        sort: 'bestseller',
      });
      setResults(retry.products);
      setOk(retry.ok);
    } else {
      setResults(products);
      setOk(answered);
    }
    setBusy(false);
  }

  function choose(value: string) {
    const question = QUESTIONS[step];
    const next = { ...answers, [question.key]: value } as Answers;
    setAnswers(next);
    if (step + 1 < QUESTIONS.length) setStep(step + 1);
    else void finish(next);
  }

  function restart() {
    setStep(0);
    setAnswers({});
    setResults(null);
    setOk(true);
  }

  if (busy) return <p className="empty-state">در حال پیدا کردن رایحه‌ی مناسب شما…</p>;

  if (results !== null) {
    const params = new URLSearchParams();
    if (answers.gender) params.set('gender', answers.gender);
    if (answers.scentFamily) params.set('scentFamily', answers.scentFamily);
    if (answers.season && answers.season !== 'چهار فصل') {
      params.set('season', answers.season);
    }
    return (
      <div>
        <h2 className="section-title">پیشنهاد رایحه‌یاب برای شما</h2>
        {!ok ? (
          <p className="empty-state">
            ارتباط با سرور محصولات برقرار نشد؛ کمی بعد دوباره تلاش کنید.
          </p>
        ) : results.length === 0 ? (
          <p className="empty-state">
            با این انتخاب‌ها عطری پیدا نشد؛ پاسخ‌ها را عوض کنید یا همه‌ی
            محصولات را ببینید.
          </p>
        ) : (
          <section className="grid" aria-label="پیشنهادهای رایحه‌یاب">
            {results.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </section>
        )}
        <div className="detail-toggles finder-actions">
          <button type="button" className="btn btn-primary" onClick={restart}>
            شروع دوباره
          </button>
          <Link href={`/products?${params.toString()}`} className="btn btn-ghost">
            مشاهده در فهرست محصولات
          </Link>
        </div>
      </div>
    );
  }

  const question = QUESTIONS[step];
  return (
    <div className="finder">
      <p className="finder-progress">
        پرسش {(step + 1).toLocaleString('fa-IR')} از {QUESTIONS.length.toLocaleString('fa-IR')}
      </p>
      <div
        className="finder-bar"
        role="progressbar"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={QUESTIONS.length}
      >
        <span style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} />
      </div>
      <h2>{question.title}</h2>
      <div className="finder-options">
        {question.options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="finder-option"
            onClick={() => choose(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {step > 0 && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setStep(step - 1)}
        >
          پرسش قبلی
        </button>
      )}
    </div>
  );
}
