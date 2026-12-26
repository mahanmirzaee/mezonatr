import { Gender } from '@prisma/client';
import {
  buildDescription,
  buildProductCreateData,
  buildProductData,
  CatalogItem,
  variantCreateData,
  variantSeedAction,
} from '../prisma/seed';

const NOTE = 'یادداشت مسافری تست';

const item: CatalogItem = {
  slug: 'test-perfume',
  nameFa: 'عطر تست',
  nameEn: 'Test Perfume',
  brand: 'برند تست',
  gender: Gender.UNISEX,
  description: 'توضیح اصلی محصول.',
  notesTop: 'ترنج',
  notesHeart: 'گل یاس',
  notesBase: 'مشک',
  season: 'چهار فصل',
  scentFamily: 'چوبی',
  keywords: 'تست test',
  isBestseller: true,
  isNew: false,
  stock50: 7,
  stock100: 3,
  imageUrl: '/products/test-perfume/main.jpg',
  imageAltUrl: '/products/test-perfume/alt.jpg',
  image50Url: '/products/test-perfume/50.jpg',
  image100Url: '/products/test-perfume/100.jpg',
};

describe('seed product data builders', () => {
  it('appends the traveller note to the description', () => {
    expect(buildDescription(item, NOTE)).toBe(`توضیح اصلی محصول.\n\n${NOTE}`);
    expect(buildProductData(item, NOTE).description).toBe(`توضیح اصلی محصول.\n\n${NOTE}`);
  });

  it('does not append the traveller note twice (idempotent re-seed)', () => {
    const once = buildDescription(item, NOTE);
    expect(buildDescription({ ...item, description: once }, NOTE)).toBe(once);
  });

  it('fills legacy combined notes from the three note layers', () => {
    const data = buildProductData(item, NOTE);
    expect(data.notes).toBe('ترنج، گل یاس، مشک');
    expect(data.notesTop).toBe('ترنج');
    expect(data.notesHeart).toBe('گل یاس');
    expect(data.notesBase).toBe('مشک');
    expect(data.scentFamily).toBe('چوبی');
    expect(data.keywords).toBe('تست test');
    expect(data.concentration).toBe('ادو پرفیوم');
    expect(data.imageAltUrl).toBe('/products/test-perfume/alt.jpg');
  });

  it('create data carries the slug; update data never touches slug or isActive', () => {
    expect(buildProductCreateData(item, NOTE).slug).toBe('test-perfume');
    const update = buildProductData(item, NOTE) as Record<string, unknown>;
    expect(update).not.toHaveProperty('slug');
    expect(update).not.toHaveProperty('isActive');
  });

  it('normalizes missing optional fields to null', () => {
    const bare: CatalogItem = {
      slug: 'bare',
      nameFa: 'خالی',
      nameEn: 'Bare',
      brand: 'برند',
      gender: Gender.MEN,
    };
    const data = buildProductData(bare, NOTE);
    expect(data.notes).toBeNull();
    expect(data.scentFamily).toBeNull();
    expect(data.imageUrl).toBeNull();
    expect(data.isBestseller).toBe(false);
    expect(data.isNew).toBe(false);
  });
});

describe('seed variant pricing (applied 2026-12-26, admin-safe re-seed)', () => {
  it('creates variants with catalog price and stock', () => {
    expect(variantCreateData('prod-1', 50, 7, 3199000)).toEqual({
      productId: 'prod-1',
      volumeMl: 50,
      priceToman: 3199000,
      stock: 7,
    });
    expect(variantCreateData('prod-1', 100, undefined, undefined).stock).toBe(0);
    expect(variantCreateData('prod-1', 100, undefined, undefined).priceToman).toBeNull();
  });

  it('fills price only when stored price is still null', () => {
    expect(variantSeedAction(null, 3199000)).toEqual({ kind: 'create' });
    expect(variantSeedAction({ priceToman: null }, 3199000)).toEqual({
      kind: 'fill-price',
      priceToman: 3199000,
    });
  });

  it('never overwrites an admin-changed price on re-seed', () => {
    expect(variantSeedAction({ priceToman: 9999000 }, 3199000)).toEqual({ kind: 'keep' });
    expect(variantSeedAction({ priceToman: 3199000 }, 3199000)).toEqual({ kind: 'keep' });
  });
});
