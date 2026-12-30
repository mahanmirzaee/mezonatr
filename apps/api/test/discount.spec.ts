import { validate } from 'class-validator';
import { UpdateProductDiscountDto } from '../src/admin/admin.controller';
import { calculateTotals } from '../src/orders/order-rules';
import {
  applyProductDiscount,
  effectivePriceToman,
  isValidDiscountPercent,
  MAX_DISCOUNT_PERCENT,
} from '../src/products/product-rules';

describe('effectivePriceToman', () => {
  it('passes the price through at 0% or with no percent', () => {
    expect(effectivePriceToman(1_550_000, 0)).toBe(1_550_000);
    expect(effectivePriceToman(1_550_000, null)).toBe(1_550_000);
    expect(effectivePriceToman(1_550_000, undefined)).toBe(1_550_000);
  });

  it('keeps an unpriced variant unpriced at any percent', () => {
    expect(effectivePriceToman(null, 50)).toBeNull();
  });

  it('applies the percent', () => {
    expect(effectivePriceToman(1_550_000, 10)).toBe(1_395_000);
    expect(effectivePriceToman(2_000_000, 25)).toBe(1_500_000);
    expect(effectivePriceToman(1_000_000, MAX_DISCOUNT_PERCENT)).toBe(100_000);
  });

  it('rounds to the nearest 1,000 تومان', () => {
    // 999,000 × 0.85 = 849,150 → 849,000
    expect(effectivePriceToman(999_000, 15)).toBe(849_000);
    // 1,234,567 × 0.67 = 827,159.89 → 827,000
    expect(effectivePriceToman(1_234_567, 33)).toBe(827_000);
    // 1,000,500 × 0.5 = 500,250 → 500,000
    expect(effectivePriceToman(1_000_500, 50)).toBe(500_000);
  });
});

describe('isValidDiscountPercent', () => {
  it('accepts the inclusive 0–90 range', () => {
    expect(isValidDiscountPercent(0)).toBe(true);
    expect(isValidDiscountPercent(45)).toBe(true);
    expect(isValidDiscountPercent(90)).toBe(true);
  });

  it('rejects out-of-range, fractional and non-numeric values', () => {
    expect(isValidDiscountPercent(91)).toBe(false);
    expect(isValidDiscountPercent(-1)).toBe(false);
    expect(isValidDiscountPercent(10.5)).toBe(false);
    expect(isValidDiscountPercent('10')).toBe(false);
    expect(isValidDiscountPercent(null)).toBe(false);
  });
});

describe('applyProductDiscount', () => {
  const product = {
    slug: 'sample',
    discountPercent: 20,
    variants: [
      { id: 'v1', priceToman: 1_000_000, compareAtToman: null },
      { id: 'v2', priceToman: 1_600_000, compareAtToman: null },
      { id: 'v3', priceToman: null, compareAtToman: null },
    ],
  };

  it('rewrites priceToman to the effective price and compareAtToman to the original', () => {
    const result = applyProductDiscount(product);
    expect(result.variants[0].priceToman).toBe(800_000);
    expect(result.variants[0].compareAtToman).toBe(1_000_000);
    expect(result.variants[1].priceToman).toBe(1_280_000);
    expect(result.variants[1].compareAtToman).toBe(1_600_000);
    expect(result.variants[2].priceToman).toBeNull();
    expect(result.variants[2].compareAtToman).toBeNull();
  });

  it('does not mutate the stored product', () => {
    applyProductDiscount(product);
    expect(product.variants[0].priceToman).toBe(1_000_000);
  });

  it('returns the product untouched at 0%', () => {
    const plain = { ...product, discountPercent: 0 };
    expect(applyProductDiscount(plain)).toBe(plain);
  });
});

describe('order totals with a product discount', () => {
  it('charges the effective price, snapshotted as the line unit price', () => {
    // Exactly what OrdersService does: unit price = effectivePriceToman.
    const unitPriceToman = effectivePriceToman(2_000_000, 25);
    expect(unitPriceToman).toBe(1_500_000);
    const totals = calculateTotals([
      { quantity: 2, unitPriceToman: unitPriceToman ?? 0 },
    ]);
    expect(totals.subtotalToman).toBe(3_000_000);
    expect(totals.discountToman).toBe(0);
    expect(totals.totalToman).toBe(3_000_000);
  });

  it('a discount code still applies on top of discounted unit prices', () => {
    const unitPriceToman = effectivePriceToman(1_000_000, 10) ?? 0;
    const totals = calculateTotals(
      [{ quantity: 1, unitPriceToman }],
      10, // order-level code percent, unchanged behaviour
    );
    expect(totals.subtotalToman).toBe(900_000);
    expect(totals.discountToman).toBe(90_000);
    expect(totals.totalToman).toBe(810_000);
  });
});

describe('UpdateProductDiscountDto validation', () => {
  async function errorsFor(value: unknown) {
    const dto = new UpdateProductDiscountDto();
    (dto as { discountPercent: unknown }).discountPercent = value;
    const errors = await validate(dto);
    return errors.flatMap((error) => Object.values(error.constraints ?? {}));
  }

  it('accepts 0, a mid value and 90', async () => {
    expect(await errorsFor(0)).toEqual([]);
    expect(await errorsFor(35)).toEqual([]);
    expect(await errorsFor(90)).toEqual([]);
  });

  it('rejects above 90 and negative percents', async () => {
    expect((await errorsFor(91)).length).toBeGreaterThan(0);
    expect((await errorsFor(100)).length).toBeGreaterThan(0);
    expect((await errorsFor(-5)).length).toBeGreaterThan(0);
  });

  it('rejects fractional percents', async () => {
    expect((await errorsFor(12.5)).length).toBeGreaterThan(0);
  });
});
