import { OrderStatus, PaymentMethod } from '@prisma/client';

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

export function calculateTotals(
  lines: PricedLine[],
  discountPercent = 0,
): { subtotalToman: number; discountToman: number; totalToman: number; giftAtomizer: boolean } {
  const subtotalToman = lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPriceToman,
    0,
  );
  const percent = Math.min(100, Math.max(0, discountPercent));
  const discountToman = Math.floor((subtotalToman * percent) / 100);
  return {
    subtotalToman,
    discountToman,
    totalToman: subtotalToman - discountToman,
    giftAtomizer: hasAtomizerGift(lines),
  };
}
