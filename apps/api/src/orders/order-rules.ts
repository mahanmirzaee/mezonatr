import { OrderStatus, PaymentMethod } from '@prisma/client';
import { randomInt } from 'node:crypto';

/**
 * Phase-1 selling rules (Mahan, 2026-12-24/25), kept as pure functions so
 * they are unit-tested without a database:
 * - Tehran: cash on delivery. Other cities: card-to-card.
 * - Buying 2+ perfumes adds a free atomizer gift.
 * The payment gateway is a later phase; GATEWAY is never chosen here.
 */

export function isTehran(city: string): boolean {
  return city.trim() === 'تهران';
}

export function paymentMethodForCity(city: string): PaymentMethod {
  return isTehran(city) ? PaymentMethod.CASH_ON_DELIVERY : PaymentMethod.CARD_TO_CARD;
}

export function initialStatusFor(method: PaymentMethod): OrderStatus {
  return method === PaymentMethod.CARD_TO_CARD
    ? OrderStatus.AWAITING_CARD_PAYMENT
    : OrderStatus.PENDING;
}

export interface PricedLine {
  quantity: number;
  unitPriceToman: number;
}

export function totalQuantity(lines: PricedLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function hasAtomizerGift(lines: PricedLine[]): boolean {
  return totalQuantity(lines) >= 2;
}

/**
 * Customer-facing order number: «MZ-» plus six digits. The space is
 * large (900k) and OrdersService retries on the unique constraint, so
 * a collision costs one retry, never a failed checkout.
 */
export function generateOrderNumber(): string {
  return `MZ-${randomInt(100_000, 1_000_000)}`;
}

/**
 * Tracking code alphabet without look-alike characters (no 0/O, 1/I/L),
 * so a customer can read the code off a screen or note without errors.
 */
const TRACKING_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateTrackingCode(length = 12): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += TRACKING_CODE_ALPHABET[randomInt(TRACKING_CODE_ALPHABET.length)];
  }
  return code;
}

export function calculateTotals(
  lines: PricedLine[],
  discountPercent = 0,
  fixedDiscountToman = 0,
): { subtotalToman: number; discountToman: number; totalToman: number; giftAtomizer: boolean } {
  const subtotalToman = lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPriceToman,
    0,
  );
  const percent = Math.min(100, Math.max(0, discountPercent));
  // A code is either percent or fixed, never both; the two parts are
  // still summed defensively and the result can never exceed the
  // subtotal, so a total can never go negative.
  const discountToman = Math.min(
    subtotalToman,
    Math.floor((subtotalToman * percent) / 100) +
      Math.max(0, Math.trunc(fixedDiscountToman)),
  );
  return {
    subtotalToman,
    discountToman,
    totalToman: subtotalToman - discountToman,
    giftAtomizer: hasAtomizerGift(lines),
  };
}

/**
 * Discount-code rules, pure so the checkout validation endpoint and
 * order creation share exactly one implementation (and one test
 * suite). The structural shape matches the DiscountCode row; `value`
 * is the source of truth and the legacy `percent` is only a fallback
 * for rows written before the typed columns existed.
 */
export interface DiscountCodeLike {
  code: string;
  type?: string | null;
  value?: number | null;
  percent?: number | null;
  isActive: boolean;
  expiresAt?: Date | null;
  minOrderToman?: number | null;
  maxUses?: number | null;
  usedCount?: number | null;
}

/** Whole percent a code grants; FIXED codes grant 0 percent. */
export function codePercent(code: DiscountCodeLike): number {
  if (code.type === 'FIXED') return 0;
  const raw =
    typeof code.value === 'number' && code.value > 0
      ? code.value
      : (code.percent ?? 0);
  // Same ceiling as the admin product discount (90%).
  return Math.min(90, Math.max(0, Math.trunc(raw)));
}

/** تومان a code takes off a subtotal; never more than the subtotal. */
export function couponDiscountToman(
  code: DiscountCodeLike,
  subtotalToman: number,
): number {
  if (subtotalToman <= 0) return 0;
  if (code.type === 'FIXED') {
    return Math.min(subtotalToman, Math.max(0, Math.trunc(code.value ?? 0)));
  }
  return Math.floor((subtotalToman * codePercent(code)) / 100);
}

/**
 * Why a code cannot be used for this subtotal right now, in Persian,
 * or null when it can. One generic «معتبر نیست» covers both a missing
 * and a deactivated code, so the public validation endpoint never
 * reveals which codes exist.
 */
export function couponProblem(
  code: DiscountCodeLike | null | undefined,
  subtotalToman: number,
  now: Date = new Date(),
): string | null {
  if (!code || !code.isActive) return 'کد تخفیف معتبر نیست';
  if (code.expiresAt && code.expiresAt.getTime() < now.getTime()) {
    return 'مهلت استفاده از این کد تخفیف تمام شده است';
  }
  if (code.maxUses != null && (code.usedCount ?? 0) >= code.maxUses) {
    return 'سقف استفاده از این کد تخفیف پر شده است';
  }
  if (code.minOrderToman != null && subtotalToman < code.minOrderToman) {
    return `این کد تخفیف برای سفارش‌های بالای ${code.minOrderToman.toLocaleString('fa-IR')} تومان است`;
  }
  return null;
}
