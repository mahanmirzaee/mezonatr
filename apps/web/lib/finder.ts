/**
 * Fragrance finder scoring.
 *
 * Pure, dependency-free ranking for /finder: every product in the
 * catalog gets a weighted score from the visitor's answers, so the
 * finder always returns the closest matches (best first) instead of
 * the old hard-filter behaviour that could end at «عطری پیدا نشد».
 * No external AI — all signals come from catalog data the API already
 * serves (notes by position, scent family, season, gender, keywords,
 * variant prices, bestseller flag).
 *
 * This module imports types only, so it can be unit-tested directly
 * with `node --test` (see finder.test.mjs).
 */
import type { Gender, Product } from './api';

export type OccasionAnswer = 'daily' | 'party' | 'date' | 'gift';
export type IntensityAnswer = 'light' | 'medium' | 'strong';
export type LeanAnswer = 'sweet' | 'fresh' | 'balanced';
export type BudgetAnswer = 'under3' | 'mid' | 'over5' | 'any';

export interface FinderAnswers {
  gender?: Gender;
  /** Single family keyword, e.g. «چوبی» — matched by containment. */
  scentFamily?: string;
  /** Single season name («بهار»…) or «چهار فصل». */
  season?: string;
  occasion?: OccasionAnswer;
  intensity?: IntensityAnswer;
  lean?: LeanAnswer;
  budget?: BudgetAnswer;
  /** Catalog ids of perfumes the visitor already loves (max 3). */
  lovedIds?: string[];
}

/** Result-page refinement chips; lighter/stronger and sweeter/fresher
 *  are mutually exclusive pairs (the UI enforces that). */
export interface FinderRefinements {
  lighter?: boolean;
  stronger?: boolean;
  sweeter?: boolean;
  fresher?: boolean;
}

export interface ScoredProduct {
  product: Product;
  score: number;
  /** Up to two factual «چرا این عطر؟» lines, strongest reason first. */
  reasons: string[];
}

/* ---------------- note helpers ---------------- */

function normalizeFa(text: string): string {
  return text.replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim().toLowerCase();
}

/** Split a comma-separated Persian note list («برگاموت، نعناع») into
 *  normalized tokens. Handles both «,» and «،» separators. */
export function splitNotes(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/[,،]/)
    .map((token) => normalizeFa(token))
    .filter(Boolean);
}

export interface NoteSets {
  top: string[];
  heart: string[];
  base: string[];
  /** Every note token, any position (incl. the legacy `notes` field). */
  all: Set<string>;
  /** Normalized token → original spelling, for display in reasons. */
  display: Map<string, string>;
}

export function noteSets(product: Product): NoteSets {
  const display = new Map<string, string>();
  const collect = (text: string | null | undefined): string[] => {
    if (!text) return [];
    const out: string[] = [];
    for (const raw of text.split(/[,،]/)) {
      const token = normalizeFa(raw);
      if (!token) continue;
      out.push(token);
      if (!display.has(token)) display.set(token, raw.trim());
    }
    return out;
  };
  const top = collect(product.notesTop);
  const heart = collect(product.notesHeart);
  const base = collect(product.notesBase);
  const all = new Set<string>([...top, ...heart, ...base, ...collect(product.notes)]);
  return { top, heart, base, all, display };
}

export interface SharedNotes {
  /** Same-position overlaps (top∩top, heart∩heart, base∩base). */
  samePosition: string[];
  /** Shared notes that sit at different positions in the two products. */
  crossPosition: string[];
}

export function sharedNotes(a: Product, b: Product): SharedNotes {
  const na = noteSets(a);
  const nb = noteSets(b);
  const same = new Set<string>();
  for (const list of ['top', 'heart', 'base'] as const) {
    for (const token of na[list]) if (nb[list].includes(token)) same.add(token);
  }
  const cross = new Set<string>();
  for (const token of na.all) {
    if (nb.all.has(token) && !same.has(token)) cross.add(token);
  }
  return { samePosition: [...same], crossPosition: [...cross] };
}

/* ---------------- character derivation ---------------- */

const STRONG_MARKERS = [
  'عود', 'چرم', 'کندر', 'کهربا', 'ادویه', 'مشک', 'دود', 'تنباکو', 'رزین', 'شرقی',
];
const LIGHT_MARKERS = [
  'مرکبات', 'برگاموت', 'ترنج', 'نعناع', 'خنک', 'آبی', 'دریایی', 'سبز', 'لیمو', 'گریپ', 'چای',
];
const SWEET_MARKERS = [
  'وانیل', 'کارامل', 'شکلات', 'عسل', 'شیرین', 'پرالین', 'تونکا', 'بادام', 'میوه',
];
const FRESH_MARKERS = [
  'مرکبات', 'برگاموت', 'ترنج', 'نعناع', 'خنک', 'آبی', 'دریایی', 'سبز', 'لیمو', 'گریپ', 'چای', 'تازه',
];

function markerHits(product: Product, markers: string[]): { count: number; firstNote: string | null } {
  const notes = noteSets(product);
  const haystacks = [product.scentFamily ?? '', product.keywords ?? ''];
  let count = 0;
  for (const marker of markers) {
    const inText = haystacks.some((h) => normalizeFa(h).includes(marker));
    const inNotes = [...notes.all].some((token) => token.includes(marker));
    if (inText || inNotes) count += 1;
  }
  let firstNote: string | null = null;
  for (const token of notes.all) {
    if (markers.some((marker) => token.includes(marker))) {
      firstNote = notes.display.get(token) ?? token;
      break;
    }
  }
  return { count, firstNote };
}

/** 0 = light, 1 = medium, 2 = strong — derived from family/keywords/notes. */
export function intensityIndex(product: Product): 0 | 1 | 2 {
  const strong = markerHits(product, STRONG_MARKERS).count;
  const light = markerHits(product, LIGHT_MARKERS).count;
  if (strong - light >= 2) return 2;
  if (light - strong >= 2) return 0;
  return 1;
}

export function minPriceToman(product: Product): number | null {
  const prices = product.variants
    .map((variant) => variant.priceToman)
    .filter((price): price is number => price !== null && price !== undefined);
  return prices.length ? Math.min(...prices) : null;
}

/* ---------------- component scores ---------------- */

interface Reason {
  points: number;
  text: string;
}

function seasonPoints(product: Product, season: string | undefined): Reason | null {
  if (!season) return null;
  const productSeason = product.season ?? '';
  if (season === 'چهار فصل') {
    if (normalizeFa(productSeason).includes('چهار فصل')) {
      return { points: 12, text: 'چهارفصل است؛ برای همه‌ی فصل‌ها' };
    }
    return { points: 6, text: '' };
  }
  if (normalizeFa(productSeason).includes(normalizeFa(season))) {
    return { points: 20, text: `مناسب فصل ${season}` };
  }
  if (normalizeFa(productSeason).includes('چهار فصل')) {
    return { points: 13, text: 'چهارفصل است؛ برای همه‌ی فصل‌ها' };
  }
  return null;
}

/** Similarity of a candidate to ONE loved perfume, from shared notes
 *  (same position weighs most) plus a shared scent family. */
export function similarityPoints(candidate: Product, loved: Product): Reason | null {
  const shared = sharedNotes(candidate, loved);
  let points =
    shared.samePosition.length * 4 + shared.crossPosition.length * 1.5;
  const familyShared =
    candidate.scentFamily &&
    loved.scentFamily &&
    (normalizeFa(candidate.scentFamily).includes(normalizeFa(loved.scentFamily)) ||
      normalizeFa(loved.scentFamily).includes(normalizeFa(candidate.scentFamily)));
  if (familyShared) points += 8;
  if (points <= 0) return null;
  const notes = noteSets(candidate);
  const shown = [...shared.samePosition, ...shared.crossPosition]
    .slice(0, 3)
    .map((token) => notes.display.get(token) ?? token);
  const text = shown.length
    ? `نت‌های مشترک با «${loved.nameFa}»: ${shown.join('، ')}`
    : `از همان خانواده‌ی بویایی «${loved.nameFa}»`;
  return { points, text };
}

/* ---------------- main ranking ---------------- */

const INTENSITY_TARGET: Record<IntensityAnswer, 0 | 1 | 2> = {
  light: 0,
  medium: 1,
  strong: 2,
};

export function scoreProduct(
  product: Product,
  answers: FinderAnswers,
  loved: Product[],
  refinements: FinderRefinements = {},
): ScoredProduct {
  let score = 0;
  const reasons: Reason[] = [];
  const add = (reason: Reason | null) => {
    if (!reason) return;
    score += reason.points;
    if (reason.text) reasons.push(reason);
  };

  /* gender — soft: a mismatch never excludes, it just scores less */
  if (answers.gender) {
    if (product.gender === answers.gender) score += 30;
    else if (product.gender === 'UNISEX') score += 16;
    else if (answers.gender === 'UNISEX') score += 8;
  }

  /* scent family */
  if (answers.scentFamily) {
    const fam = answers.scentFamily;
    if (product.scentFamily && normalizeFa(product.scentFamily).includes(normalizeFa(fam))) {
      add({ points: 26, text: `از خانواده‌ی بویایی «${product.scentFamily}»` });
    } else {
      const inKeywords = product.keywords && normalizeFa(product.keywords).includes(normalizeFa(fam));
      const inNotes = [...noteSets(product).all].some((t) => t.includes(normalizeFa(fam)));
      if (inKeywords || inNotes) {
        add({ points: 12, text: `حال‌وهوای ${fam} در نت‌هایش حس می‌شود` });
      }
    }
  }

  /* season */
  add(seasonPoints(product, answers.season));

  /* occasion — steers character, never filters */
  const intensity = intensityIndex(product);
  const sweet = markerHits(product, SWEET_MARKERS);
  const fresh = markerHits(product, FRESH_MARKERS);
  switch (answers.occasion) {
    case 'daily':
      if (fresh.count > 0) score += 8;
      if (intensity === 0) score += 8;
      break;
    case 'party':
      if (intensity === 2) score += 10;
      if (sweet.count > 0) score += 6;
      break;
    case 'date':
      if (sweet.count > 0) score += 8;
      if (intensity >= 1) score += 5;
      break;
    case 'gift':
      if (product.isBestseller) score += 10;
      if (product.gender === 'UNISEX') score += 6;
      break;
    default:
      break;
  }

  /* intensity — the answer sets a target; refinement chips shift it */
  let target: 0 | 1 | 2 | null = answers.intensity
    ? INTENSITY_TARGET[answers.intensity]
    : null;
  if (refinements.stronger) target = Math.min(2, (target ?? intensity) + 1) as 0 | 1 | 2;
  if (refinements.lighter) target = Math.max(0, (target ?? intensity) - 1) as 0 | 1 | 2;
  if (target !== null) {
    const diff = Math.abs(intensity - target);
    if (diff === 0) {
      score += 16;
      if (target === 2) reasons.push({ points: 16, text: 'شخصیتی قوی و پررنگ دارد' });
      if (target === 0) reasons.push({ points: 16, text: 'سبک و ملایم است' });
    } else if (diff === 1) {
      score += 7;
    }
  } else if (refinements.stronger || refinements.lighter) {
    /* no explicit answer: chips alone reward the shifted direction */
    if (refinements.stronger && intensity === 2) score += 10;
    if (refinements.lighter && intensity === 0) score += 10;
  }

  /* sweet / fresh lean — refinement chips override the answer */
  const lean: LeanAnswer | undefined = refinements.sweeter
    ? 'sweet'
    : refinements.fresher
      ? 'fresh'
      : answers.lean;
  if (lean === 'sweet') {
    const points = Math.min(sweet.count, 3) * 5;
    score += points;
    if (points >= 10 && sweet.firstNote) {
      reasons.push({ points, text: `نت‌های شیرین و گرم، مثل ${sweet.firstNote}` });
    }
  } else if (lean === 'fresh') {
    const points = Math.min(fresh.count, 3) * 5;
    score += points;
    if (points >= 10 && fresh.firstNote) {
      reasons.push({ points, text: `نت‌های تازه و خنک، مثل ${fresh.firstNote}` });
    }
  } else if (lean === 'balanced') {
    score += Math.abs(sweet.count - fresh.count) <= 1 ? 6 : 2;
  }
  /* chips pressed without a lean answer still nudge mid products less:
     handled above by treating the chip as the lean. */

  /* budget band */
  if (answers.budget && answers.budget !== 'any') {
    const price = minPriceToman(product);
    if (price === null) {
      score += 5;
    } else {
      const inBand =
        answers.budget === 'under3'
          ? price < 3_000_000
          : answers.budget === 'mid'
            ? price >= 3_000_000 && price <= 5_000_000
            : price > 5_000_000;
      if (inBand) score += 16;
      else {
        const distance =
          answers.budget === 'under3'
            ? price - 3_000_000
            : answers.budget === 'mid'
              ? Math.min(Math.abs(price - 3_000_000), Math.abs(price - 5_000_000))
              : 5_000_000 - price;
        if (distance <= 750_000) score += 6;
      }
    }
  }

  /* loved-perfume similarity — the strongest personal signal */
  let lovedTotal = 0;
  let bestLoved: Reason | null = null;
  for (const lovedProduct of loved) {
    const sim = similarityPoints(product, lovedProduct);
    if (!sim) continue;
    lovedTotal += sim.points;
    if (!bestLoved || sim.points > bestLoved.points) bestLoved = sim;
  }
  if (bestLoved) {
    score += Math.min(lovedTotal, 42);
    reasons.push({ points: Math.min(lovedTotal, 42), text: bestLoved.text });
  }

  /* gentle tie-breakers */
  if (product.isBestseller) {
    score += 5;
    reasons.push({ points: 5, text: 'از پرفروش‌ترین‌های مزون عطر' });
  }
  if (product.isNew) score += 2;

  reasons.sort((a, b) => b.points - a.points);
  return { product, score, reasons: reasons.slice(0, 2).map((r) => r.text) };
}

/**
 * Rank the whole catalog for the finder. The loved perfumes themselves
 * are excluded from the results (the visitor already has them), and
 * the list is never empty while the catalog is non-empty.
 */
export function rankProducts(
  catalog: Product[],
  answers: FinderAnswers,
  refinements: FinderRefinements = {},
  limit = 6,
): ScoredProduct[] {
  const lovedIds = new Set(answers.lovedIds ?? []);
  const loved = catalog.filter((p) => lovedIds.has(p.id));
  return catalog
    .filter((p) => !lovedIds.has(p.id))
    .map((p) => scoreProduct(p, answers, loved, refinements))
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.product.isBestseller) - Number(a.product.isBestseller) ||
        a.product.nameFa.localeCompare(b.product.nameFa, 'fa'),
    )
    .slice(0, limit);
}
