/**
 * Product discount rules — the single source of truth for the admin
 * «درصد تخفیف». A product carries discountPercent (0–90). When it is
 * above zero, the price a customer SEES is the price they PAY:
 *
 * - the public API rewrites each variant's priceToman to the effective
 *   price and exposes the original as compareAtToman (the field the
 *   storefront already renders struck-through);
 * - order creation charges the same effective price and snapshots it
 *   as the order item's unitPriceToman;
 * - the product JSON-LD reads priceToman from the public response, so
 *   it carries the effective price too.
 *
 * Raw variant prices in the database are never rewritten, so removing
 * the discount (back to 0) restores the original prices exactly.
 */
export const MIN_DISCOUNT_PERCENT = 0;
export const MAX_DISCOUNT_PERCENT = 90;

export function isValidDiscountPercent(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_DISCOUNT_PERCENT &&
    value <= MAX_DISCOUNT_PERCENT
  );
}

/**
 * Effective price in تومان: price × (1 − percent/100), rounded to the
 * nearest 1,000 تومان so discounted prices stay as clean as the
 * catalog's hand-set ones. 0% (or a missing percent) passes the price
 * through untouched; an unpriced variant stays unpriced.
 */
export function effectivePriceToman(
  priceToman: number | null,
  discountPercent: number | null | undefined,
): number | null {
  if (priceToman === null) return null;
  const percent = discountPercent ?? 0;
  if (percent <= 0) return priceToman;
  return Math.round((priceToman * (1 - percent / 100)) / 1000) * 1000;
}

/**
 * Rewrite a product's variant prices for public display: priceToman
 * becomes the effective price and compareAtToman the original. With no
 * discount the product is returned untouched, so the legacy per-variant
 * compareAtToman (unused by the current catalog) keeps its meaning.
 */
export function applyProductDiscount<
  T extends {
    discountPercent?: number | null;
    variants: Array<{ priceToman: number | null; compareAtToman?: number | null }>;
  },
>(product: T): T {
  const percent = product.discountPercent ?? 0;
  if (percent <= 0) return product;
  return {
    ...product,
    variants: product.variants.map((variant) => ({
      ...variant,
      priceToman: effectivePriceToman(variant.priceToman, percent),
      compareAtToman: variant.priceToman,
    })),
  };
}
