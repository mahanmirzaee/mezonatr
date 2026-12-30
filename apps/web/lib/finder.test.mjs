/**
 * Unit tests for the finder scoring module (lib/finder.ts).
 * Run with: npm test  (in apps/web) — uses node:test only, no runner
 * dependency; Node ≥23 strips the TypeScript types from finder.ts.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  intensityIndex,
  rankProducts,
  scoreProduct,
  sharedNotes,
  similarityPoints,
  splitNotes,
} from './finder.ts';

let seq = 0;
function makeProduct(partial = {}) {
  seq += 1;
  return {
    id: `p${seq}`,
    slug: `p${seq}`,
    nameFa: `عطر ${seq}`,
    nameEn: `Perfume ${seq}`,
    brand: 'برند',
    gender: 'UNISEX',
    description: null,
    notes: null,
    notesTop: null,
    notesHeart: null,
    notesBase: null,
    season: null,
    scentFamily: null,
    keywords: null,
    concentration: null,
    imageUrl: null,
    imageAltUrl: null,
    image50Url: null,
    image100Url: null,
    isBestseller: false,
    isNew: false,
    discountPercent: 0,
    variants: [{ id: `v${seq}`, volumeMl: 50, priceToman: 2_000_000, compareAtToman: null, stockStatus: 'IN_STOCK', inStock: true }],
    ...partial,
  };
}

test('splitNotes splits on both comma styles and normalizes Arabic letters', () => {
  assert.deepEqual(splitNotes('برگاموت، نعناع, ليمون'), ['برگاموت', 'نعناع', 'لیمون']);
  assert.deepEqual(splitNotes(null), []);
  assert.deepEqual(splitNotes('  '), []);
});

test('sharedNotes weights same-position overlaps separately from cross-position', () => {
  const a = makeProduct({ notesTop: 'برگاموت، نعناع', notesHeart: 'رز', notesBase: 'مشک' });
  const b = makeProduct({ notesTop: 'برگاموت', notesHeart: 'یاس', notesBase: 'نعناع، مشک' });
  const shared = sharedNotes(a, b);
  // برگاموت (top∩top) and مشک (base∩base) are same-position; نعناع moved.
  assert.deepEqual([...shared.samePosition].sort(), ['برگاموت', 'مشک']);
  assert.deepEqual(shared.crossPosition, ['نعناع']);
});

test('season fit: exact season beats four-season, four-season beats off-season', () => {
  const answers = { season: 'زمستان' };
  const exact = makeProduct({ season: 'پاییز و زمستان' });
  const allSeason = makeProduct({ season: 'چهار فصل' });
  const offSeason = makeProduct({ season: 'بهار و تابستان' });
  const sExact = scoreProduct(exact, answers, []).score;
  const sAll = scoreProduct(allSeason, answers, []).score;
  const sOff = scoreProduct(offSeason, answers, []).score;
  assert.ok(sExact > sAll, `exact ${sExact} > four-season ${sAll}`);
  assert.ok(sAll > sOff, `four-season ${sAll} > off-season ${sOff}`);
});

test('similarity boost: a candidate sharing notes with a loved perfume outranks a twin without them', () => {
  const loved = makeProduct({
    nameFa: 'محبوب من',
    notesTop: 'برگاموت، نعناع',
    notesHeart: 'اسطوخودوس',
    notesBase: 'چوب صندل',
    scentFamily: 'چوبی',
  });
  const twin = { gender: 'MEN', scentFamily: 'چوبی', season: 'چهار فصل' };
  const similar = makeProduct({ ...twin, notesTop: 'برگاموت', notesHeart: 'اسطوخودوس', notesBase: 'مشک' });
  const unrelated = makeProduct({ ...twin, notesTop: 'لیمو', notesHeart: 'رز', notesBase: 'وانیل' });
  const answers = { gender: 'MEN', lovedIds: [loved.id] };
  const ranked = rankProducts([unrelated, similar, loved], answers);
  assert.equal(ranked[0].product.id, similar.id);
  assert.ok(!ranked.some((r) => r.product.id === loved.id), 'loved perfume itself is excluded');
  assert.ok(ranked[0].reasons.some((r) => r.includes('نت‌های مشترک')), 'reason names the shared notes');
  const sim = similarityPoints(similar, loved);
  assert.ok(sim && sim.points > 0);
});

test('refinement chips re-rank: «قوی‌تر» lifts the strong perfume, «ملایم‌تر» lifts the light one', () => {
  const strong = makeProduct({
    nameFa: 'قوی',
    scentFamily: 'شرقی و گرم',
    keywords: 'عود و چرم',
    notesBase: 'عود، کندر، کهربا',
  });
  const light = makeProduct({
    nameFa: 'سبک',
    scentFamily: 'مرکباتی و تازه',
    notesTop: 'برگاموت، لیمو، نعناع',
  });
  assert.equal(intensityIndex(strong), 2);
  assert.equal(intensityIndex(light), 0);
  const base = rankProducts([strong, light], {});
  const stronger = rankProducts([light, strong], {}, { stronger: true });
  const lighter = rankProducts([strong, light], {}, { lighter: true });
  assert.notEqual(base[0].product.id, undefined);
  assert.equal(stronger[0].product.id, strong.id);
  assert.equal(lighter[0].product.id, light.id);
  const sweet = makeProduct({ nameFa: 'شیرین', notesHeart: 'وانیل، کارامل', notesBase: 'تونکا' });
  const fresh = makeProduct({ nameFa: 'تازه', notesTop: 'برگاموت، نعناع' });
  assert.equal(rankProducts([fresh, sweet], {}, { sweeter: true })[0].product.id, sweet.id);
  assert.equal(rankProducts([sweet, fresh], {}, { fresher: true })[0].product.id, fresh.id);
});

test('ranking is never empty and respects the limit, even for mismatched answers', () => {
  const catalog = Array.from({ length: 10 }, (_, i) =>
    makeProduct({ gender: i % 2 ? 'MEN' : 'WOMEN', season: 'بهار و تابستان' }),
  );
  const ranked = rankProducts(catalog, {
    gender: 'WOMEN',
    season: 'زمستان',
    scentFamily: 'چرمی',
    budget: 'over5',
  });
  assert.equal(ranked.length, 6);
  assert.ok(ranked.every((r) => Number.isFinite(r.score)));
});
