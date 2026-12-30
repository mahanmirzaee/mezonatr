'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  fetchProducts,
  formatNumber,
  includesFa,
  type Gender,
  type Product,
} from '@/lib/api';
import {
  rankProducts,
  type BudgetAnswer,
  type FinderAnswers,
  type FinderRefinements,
  type IntensityAnswer,
  type LeanAnswer,
  type OccasionAnswer,
} from '@/lib/finder';
import ProductCard from './ProductCard';

type AnswerValue =
  | Gender
  | OccasionAnswer
  | IntensityAnswer
  | LeanAnswer
  | BudgetAnswer
  | string;

interface Question {
  key: 'gender' | 'scentFamily' | 'season' | 'occasion' | 'intensity' | 'lean' | 'budget';
  title: string;
  options: { label: string; value: AnswerValue }[];
}

const QUESTIONS: Question[] = [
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
      { label: 'مهم نیست', value: '' },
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
    key: 'occasion',
    title: 'بیشتر برای چه موقعیتی می‌خواهید؟',
    options: [
      { label: 'روزانه و سر کار', value: 'daily' },
      { label: 'مهمانی و دورهمی', value: 'party' },
      { label: 'قرار و مناسبت خاص', value: 'date' },
      { label: 'برای هدیه', value: 'gift' },
    ],
  },
  {
    key: 'intensity',
    title: 'دوست دارید رایحه چقدر قوی باشد؟',
    options: [
      { label: 'ملایم و سبک', value: 'light' },
      { label: 'متوسط', value: 'medium' },
      { label: 'قوی و پررنگ', value: 'strong' },
    ],
  },
  {
    key: 'lean',
    title: 'رایحه بیشتر به کدام سمت برود؟',
    options: [
      { label: 'شیرین و گرم', value: 'sweet' },
      { label: 'تازه و خنک', value: 'fresh' },
      { label: 'متعادل، بین این دو', value: 'balanced' },
    ],
  },
  {
    key: 'budget',
    title: 'بودجه‌تان حدوداً چقدر است؟',
    options: [
      { label: 'تا ۳ میلیون تومان', value: 'under3' },
      { label: '۳ تا ۵ میلیون تومان', value: 'mid' },
      { label: 'بالای ۵ میلیون تومان', value: 'over5' },
      { label: 'مهم نیست', value: 'any' },
    ],
  },
];

const MAX_LOVED = 3;
const TOTAL_STEPS = QUESTIONS.length + 1; // + the loved-perfumes step

const REFINEMENT_CHIPS: {
  key: keyof FinderRefinements;
  label: string;
  clears: keyof FinderRefinements;
}[] = [
  { key: 'lighter', label: 'ملایم‌تر', clears: 'stronger' },
  { key: 'stronger', label: 'قوی‌تر', clears: 'lighter' },
  { key: 'sweeter', label: 'شیرین‌تر', clears: 'fresher' },
  { key: 'fresher', label: 'تازه‌تر', clears: 'sweeter' },
];

export default function FinderClient() {
  const [catalog, setCatalog] = useState<Product[] | null>(null);
  const [loadOk, setLoadOk] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<FinderAnswers>({});
  const [lovedIds, setLovedIds] = useState<string[]>([]);
  const [lovedSearch, setLovedSearch] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [refinements, setRefinements] = useState<FinderRefinements>({});

  useEffect(() => {
    let cancelled = false;
    setCatalog(null);
    void fetchProducts().then(({ products, ok }) => {
      if (cancelled) return;
      setCatalog(products);
      setLoadOk(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const fullAnswers = useMemo<FinderAnswers>(
    () => ({ ...answers, lovedIds }),
    [answers, lovedIds],
  );
  const ranked = useMemo(
    () =>
      catalog && showResults
        ? rankProducts(catalog, fullAnswers, refinements, 6)
        : [],
    [catalog, fullAnswers, refinements, showResults],
  );

  const lovedCandidates = useMemo(() => {
    if (!catalog) return [];
    const sorted = [...catalog].sort(
      (a, b) => Number(b.isBestseller) - Number(a.isBestseller),
    );
    const term = lovedSearch.trim();
    const filtered = term
      ? sorted.filter(
          (p) =>
            includesFa(p.nameFa, term) ||
            includesFa(p.nameEn, term) ||
            includesFa(p.brand, term),
        )
      : sorted;
    return filtered.slice(0, 30);
  }, [catalog, lovedSearch]);

  function choose(question: Question, value: AnswerValue) {
    const next = { ...answers };
    if (value === '' || value === 'any') {
      if (question.key === 'budget' && value === 'any') next.budget = 'any';
      else delete next[question.key];
    } else {
      (next as Record<string, AnswerValue>)[question.key] = value;
    }
    setAnswers(next);
    setStep(step + 1);
  }

  function toggleLoved(product: Product) {
    setLovedIds((current) => {
      if (current.includes(product.id)) {
        return current.filter((id) => id !== product.id);
      }
      if (current.length >= MAX_LOVED) return current;
      return [...current, product.id];
    });
  }

  function toggleRefinement(chip: (typeof REFINEMENT_CHIPS)[number]) {
    setRefinements((current) => {
      const next = { ...current };
      if (next[chip.key]) {
        delete next[chip.key];
      } else {
        next[chip.key] = true;
        delete next[chip.clears];
      }
      return next;
    });
  }

  function restart() {
    setStep(0);
    setAnswers({});
    setLovedIds([]);
    setLovedSearch('');
    setRefinements({});
    setShowResults(false);
  }

  if (catalog === null) {
    return <p className="empty-state">در حال بارگذاری کاتالوگ عطرها…</p>;
  }

  if (!loadOk) {
    return (
      <div className="finder">
        <p className="empty-state">
          ارتباط با سرور محصولات برقرار نشد؛ کمی بعد دوباره تلاش کنید.
        </p>
        <div className="finder-step-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setReloadTick((tick) => tick + 1)}
          >
            تلاش دوباره
          </button>
        </div>
      </div>
    );
  }

  if (catalog.length === 0) {
    return (
      <p className="empty-state">
        محصولات به‌زودی در فروشگاه قرار می‌گیرند؛ لطفاً کمی بعد دوباره سر
        بزنید.
      </p>
    );
  }

  if (showResults) {
    const params = new URLSearchParams();
    if (answers.gender) params.set('gender', answers.gender);
    if (answers.scentFamily) params.set('scentFamily', answers.scentFamily);
    if (answers.season && answers.season !== 'چهار فصل') {
      params.set('season', answers.season);
    }
    return (
      <div>
        <h2 className="section-title">پیشنهاد رایحه‌یاب برای شما</h2>
        <div className="finder-chips" role="group" aria-label="دقیق‌تر کردن پیشنهادها">
          {REFINEMENT_CHIPS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className={`finder-chip${refinements[chip.key] ? ' active' : ''}`}
              aria-pressed={Boolean(refinements[chip.key])}
              onClick={() => toggleRefinement(chip)}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <section className="grid" aria-label="پیشنهادهای رایحه‌یاب">
          {ranked.map(({ product, reasons }) => (
            <div key={product.id} className="finder-result">
              <ProductCard product={product} />
              <p className="finder-reason">
                <strong>چرا این عطر؟ </strong>
                {reasons.length > 0
                  ? reasons.join('؛ ')
                  : 'نزدیک‌ترین گزینه به سلیقه‌ی شما در کاتالوگ'}
              </p>
            </div>
          ))}
        </section>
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

  const onLovedStep = step >= QUESTIONS.length;
  return (
    <div className="finder">
      <p className="finder-progress">
        پرسش {formatNumber(step + 1)} از {formatNumber(TOTAL_STEPS)}
      </p>
      <div
        className="finder-bar"
        role="progressbar"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={TOTAL_STEPS}
      >
        <span style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }} />
      </div>

      {onLovedStep ? (
        <>
          <h2>کدام عطرها را همین حالا هم دوست دارید؟</h2>
          <p>
            تا {formatNumber(MAX_LOVED)} عطر انتخاب کنید تا پیشنهادها به
            سلیقه‌ی واقعی‌تان نزدیک‌تر شوند؛ اگر عطری در ذهن‌تان نیست، همین
            مرحله را رد کنید.
          </p>
          <div className="finder-loved">
            <label className="sr-only" htmlFor="finder-loved-search">
              جست‌وجوی عطر محبوب
            </label>
            <input
              id="finder-loved-search"
              className="finder-search"
              type="search"
              value={lovedSearch}
              onChange={(event) => setLovedSearch(event.target.value)}
              placeholder="نام عطر یا برند را بنویسید…"
            />
            {lovedIds.length > 0 && (
              <div className="finder-selected" aria-label="عطرهای انتخاب‌شده">
                {lovedIds.map((id) => {
                  const product = catalog.find((p) => p.id === id);
                  if (!product) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="finder-chip active"
                      onClick={() => toggleLoved(product)}
                      aria-label={`حذف ${product.nameFa}`}
                    >
                      {product.nameFa} ✕
                    </button>
                  );
                })}
              </div>
            )}
            <div className="finder-loved-list">
              {lovedCandidates.length === 0 ? (
                <p className="empty-state">عطری با این نام پیدا نشد.</p>
              ) : (
                lovedCandidates.map((product) => {
                  const selected = lovedIds.includes(product.id);
                  const disabled = !selected && lovedIds.length >= MAX_LOVED;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      className={`finder-loved-item${selected ? ' selected' : ''}`}
                      aria-pressed={selected}
                      disabled={disabled}
                      onClick={() => toggleLoved(product)}
                    >
                      <span>{product.nameFa}</span>
                      <small>
                        {product.brand}
                        {product.isBestseller ? ' · پرفروش' : ''}
                      </small>
                    </button>
                  );
                })
              )}
            </div>
          </div>
          <div className="finder-step-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setStep(step - 1)}
            >
              پرسش قبلی
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowResults(true)}
            >
              {lovedIds.length > 0 ? 'دیدن پیشنهادها' : 'رد کردن و دیدن پیشنهادها'}
            </button>
          </div>
        </>
      ) : (
        <>
          <h2>{QUESTIONS[step].title}</h2>
          <div className="finder-options">
            {QUESTIONS[step].options.map((option) => (
              <button
                key={option.label}
                type="button"
                className="finder-option"
                onClick={() => choose(QUESTIONS[step], option.value)}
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
        </>
      )}
    </div>
  );
}
