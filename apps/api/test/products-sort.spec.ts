import { Gender } from '@prisma/client';
import {
  gendersForSection,
  minVariantPrice,
  sortProductsByPrice,
} from '../src/products/products.service';

const product = (slug: string, prices: Array<number | null>) => ({
  slug,
  variants: prices.map((priceToman) => ({ priceToman })),
});

describe('product price sort (unpriced last in both directions)', () => {
  const catalog = [
    product('unpriced-a', [null, null]),
    product('mid', [3_000_000, 5_000_000]),
    product('cheap', [1_000_000, null]),
    product('unpriced-b', [null, null]),
    product('expensive', [9_000_000, 12_000_000]),
  ];

  it('sorts ascending by cheapest variant, unpriced last', () => {
    const sorted = sortProductsByPrice(catalog, 'asc').map((p) => p.slug);
    expect(sorted).toEqual(['cheap', 'mid', 'expensive', 'unpriced-a', 'unpriced-b']);
  });

  it('sorts descending by cheapest variant, unpriced still last', () => {
    const sorted = sortProductsByPrice(catalog, 'desc').map((p) => p.slug);
    expect(sorted).toEqual(['expensive', 'mid', 'cheap', 'unpriced-a', 'unpriced-b']);
  });

  it('keeps incoming order for equal prices and among unpriced (stable)', () => {
    const tied = [
      product('first', [2_000_000]),
      product('second', [null, 2_000_000]),
      product('third', [2_000_000, 4_000_000]),
    ];
    expect(sortProductsByPrice(tied, 'asc').map((p) => p.slug)).toEqual([
      'first',
      'second',
      'third',
    ]);
    expect(sortProductsByPrice(tied, 'desc').map((p) => p.slug)).toEqual([
      'first',
      'second',
      'third',
    ]);
  });

  it('does not mutate the input array', () => {
    const input = [...catalog];
    sortProductsByPrice(input, 'asc');
    expect(input.map((p) => p.slug)).toEqual(catalog.map((p) => p.slug));
  });

  it('minVariantPrice ignores null variants and is null when all unpriced', () => {
    expect(minVariantPrice([{ priceToman: null }, { priceToman: 500 }])).toBe(500);
    expect(minVariantPrice([{ priceToman: null }, { priceToman: null }])).toBeNull();
    expect(minVariantPrice([])).toBeNull();
  });
});

describe('gender section membership', () => {
  it('unisex appears in the men and women sections', () => {
    expect(gendersForSection('MEN')).toEqual([Gender.MEN, Gender.UNISEX]);
    expect(gendersForSection('WOMEN')).toEqual([Gender.WOMEN, Gender.UNISEX]);
  });

  it('unisex section contains only unisex', () => {
    expect(gendersForSection('UNISEX')).toEqual([Gender.UNISEX]);
  });

  it('missing or unknown gender means no filter', () => {
    expect(gendersForSection(undefined)).toBeUndefined();
    expect(gendersForSection('')).toBeUndefined();
    expect(gendersForSection('kids')).toBeUndefined();
  });
});
