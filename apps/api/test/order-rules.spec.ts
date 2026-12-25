import { OrderStatus, PaymentMethod } from '@prisma/client';
import {
  calculateTotals,
  hasAtomizerGift,
  initialStatusFor,
  paymentMethodForCity,
} from '../src/orders/order-rules';

describe('order rules (phase 1)', () => {
  it('adds the free atomizer gift at 2+ perfumes, not at 1', () => {
    expect(hasAtomizerGift([{ quantity: 1, unitPriceToman: 100 }])).toBe(false);
    expect(hasAtomizerGift([{ quantity: 2, unitPriceToman: 100 }])).toBe(true);
    expect(
      hasAtomizerGift([
        { quantity: 1, unitPriceToman: 100 },
        { quantity: 1, unitPriceToman: 200 },
      ]),
    ).toBe(true);
  });

  it('calculates totals and gift together', () => {
    const totals = calculateTotals(
      [
        { quantity: 1, unitPriceToman: 1_000_000 },
        { quantity: 1, unitPriceToman: 2_000_000 },
      ],
      10,
    );
    expect(totals).toEqual({
      subtotalToman: 3_000_000,
      discountToman: 300_000,
      totalToman: 2_700_000,
      giftAtomizer: true,
    });
  });

  it('Tehran is cash on delivery, other cities are card-to-card', () => {
    expect(paymentMethodForCity('تهران')).toBe(PaymentMethod.CASH_ON_DELIVERY);
    expect(paymentMethodForCity('مشهد')).toBe(PaymentMethod.CARD_TO_CARD);
    expect(initialStatusFor(PaymentMethod.CARD_TO_CARD)).toBe(
      OrderStatus.AWAITING_CARD_PAYMENT,
    );
    expect(initialStatusFor(PaymentMethod.CASH_ON_DELIVERY)).toBe(OrderStatus.PENDING);
  });
});
