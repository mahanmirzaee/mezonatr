import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  emailOutboxDelegate,
  MailOutboxService,
} from '../notifications/mail-outbox.service';
import { PrismaService } from '../prisma/prisma.service';
import { effectivePriceToman } from '../products/product-rules';
import { CreateOrderDto, TrackOrderDto } from './orders.dto';
import {
  calculateTotals,
  codePercent,
  couponDiscountToman,
  couponProblem,
  generateOrderNumber,
  generateTrackingCode,
  initialStatusFor,
  paymentMethodForCity,
  type DiscountCodeLike,
} from './order-rules';

/** One generic answer for every tracking mismatch (see track()). */
export const TRACK_ORDER_NOT_FOUND_MESSAGE = 'سفارش با این مشخصات پیدا نشد';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    // Optional so unit tests can construct the service with Prisma only.
    @Optional()
    private readonly outbox?: MailOutboxService,
  ) {}

  /**
   * The email an order can later be tracked with: the one typed at
   * checkout wins; for a signed-in customer who skipped it, fall back
   * to the account email. Stored lowercased so lookup is forgiving.
   */
  private async resolveCustomerEmail(
    dto: CreateOrderDto,
    userId?: string,
  ): Promise<string | null> {
    const typed = dto.email?.trim().toLowerCase();
    if (typed) return typed;
    if (userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      return user?.email?.trim().toLowerCase() ?? null;
    }
    return null;
  }

  /**
   * Normalize the gift-pack fields of a checkout. `isGift` is DERIVED by
   * the caller from the items' pack types (any GIFT line makes the
   * order a gift) — a client-sent flag is never trusted. A non-gift
   * order stores no gift data at all. A gift order MUST name its
   * recipient completely (the recipient is the shipping destination);
   * the phone shape is also re-checked here because the service is the
   * last line of defense when the DTO pipe is bypassed.
   */
  private giftFieldsFor(
    dto: CreateOrderDto,
    isGift: boolean,
  ): {
    isGift: boolean;
    giftRecipientName: string | null;
    giftRecipientPhone: string | null;
    giftRecipientCity: string | null;
    giftRecipientAddress: string | null;
    giftMessage: string | null;
    giftShowSenderName: boolean;
  } {
    if (!isGift) {
      return {
        isGift: false,
        giftRecipientName: null,
        giftRecipientPhone: null,
        giftRecipientCity: null,
        giftRecipientAddress: null,
        giftMessage: null,
        giftShowSenderName: true,
      };
    }
    const recipientName = dto.giftRecipientName?.trim() ?? '';
    const recipientPhone = dto.giftRecipientPhone?.trim() ?? '';
    const recipientCity = dto.giftRecipientCity?.trim() ?? '';
    const recipientAddress = dto.giftRecipientAddress?.trim() ?? '';
    if (!recipientName || !recipientCity || !recipientAddress) {
      throw new BadRequestException(
        'برای سفارش هدیه، نام، شهر و نشانی گیرنده لازم است',
      );
    }
    if (!/^09\d{9}$/.test(recipientPhone)) {
      throw new BadRequestException('شماره موبایل گیرنده معتبر نیست');
    }
    return {
      isGift: true,
      giftRecipientName: recipientName,
      giftRecipientPhone: recipientPhone,
      giftRecipientCity: recipientCity,
      giftRecipientAddress: recipientAddress,
      giftMessage: dto.giftMessage?.trim() || null,
      giftShowSenderName: dto.giftShowSenderName ?? true,
    };
  }

  /**
   * Guest and signed-in checkout share this path; userId is set when a valid
   * token was presented. Prices and stock are always read server-side.
   *
   * Stock safety (review fix): duplicate cart lines for the same variant are
   * merged before any check, and the decrement itself is conditional —
   * inside the transaction each variant is decremented only while its stock
   * still covers the quantity (`stock >= quantity`). Two simultaneous
   * checkouts therefore cannot oversell or drive stock negative; the loser
   * gets a clear out-of-stock error and the whole order rolls back.
   */
  async create(dto: CreateOrderDto, userId?: string) {
    // Merge duplicate lines for the same variant AND pack so stock is
    // checked and decremented against the TOTAL quantity, not line by
    // line. The same variant in two different packs stays two lines —
    // a cart line is variant + pack.
    type PackType = 'REGULAR' | 'GIFT';
    const quantityByLine = new Map<
      string,
      { variantId: string; packType: PackType; quantity: number }
    >();
    const quantityByVariant = new Map<string, number>();
    for (const item of dto.items) {
      const packType: PackType = item.packType ?? 'REGULAR';
      const key = `${item.variantId}|${packType}`;
      const existing = quantityByLine.get(key);
      quantityByLine.set(key, {
        variantId: item.variantId,
        packType,
        quantity: (existing?.quantity ?? 0) + item.quantity,
      });
      quantityByVariant.set(
        item.variantId,
        (quantityByVariant.get(item.variantId) ?? 0) + item.quantity,
      );
    }
    const mergedItems = [...quantityByLine.values()];

    const variantIds = [...quantityByVariant.keys()];
    const variants = await this.prisma.productVariant.findMany({
      where: { id: { in: variantIds } },
      include: { product: true },
    });
    const byId = new Map(variants.map((variant) => [variant.id, variant]));

    const lines = mergedItems.map((item) => {
      const variant = byId.get(item.variantId);
      if (!variant || !variant.product.isActive) {
        throw new BadRequestException('یکی از محصولات سبد پیدا نشد');
      }
      if (variant.priceToman === null) {
        // «قیمت به‌زودی» products cannot be ordered.
        throw new BadRequestException(
          `قیمت «${variant.product.nameFa}» هنوز مشخص نشده و قابل سفارش نیست`,
        );
      }
      if (variant.product.manualOutOfStock) {
        // The admin's manual «ناموجود» switch wins over the stored
        // stock numbers: the shelf is empty even if the count is stale.
        throw new BadRequestException(
          `«${variant.product.nameFa}» در حال حاضر ناموجود است`,
        );
      }
      // Stock must cover the variant's TOTAL across packs, not just
      // this line; the conditional in-transaction decrement re-checks
      // per line, so two pack lines can never oversell together.
      if (variant.stock < (quantityByVariant.get(item.variantId) ?? 0)) {
        throw new BadRequestException(`موجودی «${variant.product.nameFa}» کافی نیست`);
      }
      return {
        variant,
        quantity: item.quantity,
        // The customer pays the product's discounted price, exactly as
        // displayed: the order snapshots the EFFECTIVE price (the null
        // case already threw above). A discount code, when present,
        // still applies on top via calculateTotals, as before.
        unitPriceToman:
          effectivePriceToman(variant.priceToman, variant.product.discountPercent) ??
          variant.priceToman,
        packType: item.packType,
      };
    });

    // Discount code: validated against the REAL subtotal (server-side
    // line prices), then applied as percent or fixed تومان. The usage
    // counter is only incremented inside the order transaction below,
    // conditionally on the cap, so failed or capped-out checkouts
    // never consume a use.
    const subtotalToman = lines.reduce(
      (sum, line) => sum + line.quantity * line.unitPriceToman,
      0,
    );
    let coupon: DiscountCodeLike | null = null;
    let appliedCode: string | undefined;
    if (dto.discountCode?.trim()) {
      appliedCode = dto.discountCode.trim();
      coupon = await this.prisma.discountCode.findUnique({
        where: { code: appliedCode },
      });
      const problem = couponProblem(coupon, subtotalToman);
      if (problem) {
        throw new BadRequestException(problem);
      }
    }

    const totals = calculateTotals(
      lines,
      coupon ? codePercent(coupon) : 0,
      coupon?.type === 'FIXED' ? couponDiscountToman(coupon, subtotalToman) : 0,
    );
    const paymentMethod = paymentMethodForCity(dto.city);
    const customerEmail = await this.resolveCustomerEmail(dto, userId);
    // The order is a gift iff at least one line carries the gift pack.
    const gift = this.giftFieldsFor(
      dto,
      lines.some((line) => line.packType === 'GIFT'),
    );

    // The order number is short and human-friendly, so two checkouts can
    // draw the same one. The unique constraint turns that into a P2002
    // inside the transaction; the whole attempt rolls back (stock
    // decrements included) and we simply draw a fresh number and retry.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const orderNumber = generateOrderNumber();
      const trackingCode = generateTrackingCode();
      try {
        const order = await this.prisma.$transaction(async (tx) => {
          if (coupon && appliedCode) {
            // Atomic usage increment: succeeds only while the code is
            // still active and under its cap at THIS moment. count 0
            // means a simultaneous checkout took the last use (or the
            // admin just deactivated it) — the whole order rolls back.
            const incremented = await tx.discountCode.updateMany({
              where: {
                code: appliedCode,
                isActive: true,
                ...(coupon.maxUses != null
                  ? { usedCount: { lt: coupon.maxUses } }
                  : {}),
              },
              data: { usedCount: { increment: 1 } },
            });
            if (incremented.count !== 1) {
              throw new BadRequestException(
                'سقف استفاده از این کد تخفیف پر شده است',
              );
            }
          }
          for (const line of lines) {
            // Conditional decrement: succeeds only if stock still covers the
            // quantity at THIS moment, inside the transaction. count === 0
            // means a simultaneous checkout took the stock first.
            const decremented = await tx.productVariant.updateMany({
              where: { id: line.variant.id, stock: { gte: line.quantity } },
              data: { stock: { decrement: line.quantity } },
            });
            if (decremented.count !== 1) {
              throw new BadRequestException(
                `موجودی «${line.variant.product.nameFa}» کافی نیست`,
              );
            }
          }
          const created = await tx.order.create({
            data: {
              userId,
              customerName: dto.customerName,
              phone: dto.phone,
              city: dto.city,
              address: dto.address,
              paymentMethod,
              status: initialStatusFor(paymentMethod),
              subtotalToman: totals.subtotalToman,
              discountToman: totals.discountToman,
              totalToman: totals.totalToman,
              giftAtomizer: totals.giftAtomizer,
              discountCode: appliedCode,
              orderNumber,
              trackingCode,
              customerEmail,
              isGift: gift.isGift,
              giftRecipientName: gift.giftRecipientName,
              giftRecipientPhone: gift.giftRecipientPhone,
              giftRecipientCity: gift.giftRecipientCity,
              giftRecipientAddress: gift.giftRecipientAddress,
              giftMessage: gift.giftMessage,
              giftShowSenderName: gift.giftShowSenderName,
              items: {
                create: lines.map((line) => ({
                  variantId: line.variant.id,
                  quantity: line.quantity,
                  unitPriceToman: line.unitPriceToman,
                  packType: line.packType,
                })),
              },
            },
            include: { items: true },
          });
          // Persist-then-send: the owner-notification email is recorded in
          // the SAME transaction as the order, so it survives a restart and
          // is retried until delivered (see MailOutboxService).
          await emailOutboxDelegate(tx).create({
            data: MailOutboxService.rowFor({
              orderId: created.id,
              customerName: dto.customerName,
              phone: dto.phone,
              city: dto.city,
              address: dto.address,
              paymentMethod,
              totalToman: totals.totalToman,
              giftAtomizer: totals.giftAtomizer,
              isGift: gift.isGift,
              giftRecipientName: gift.giftRecipientName,
              giftRecipientPhone: gift.giftRecipientPhone,
              giftRecipientCity: gift.giftRecipientCity,
              giftRecipientAddress: gift.giftRecipientAddress,
              giftMessage: gift.giftMessage,
              giftShowSenderName: gift.giftShowSenderName,
              lines: lines.map((line) => ({
                nameFa: line.variant.product.nameFa,
                volumeMl: line.variant.volumeMl,
                quantity: line.quantity,
                unitPriceToman: line.unitPriceToman,
                packType: line.packType,
              })),
            }),
          });
          return created;
        });

        // First delivery attempt right away, fire-and-forget: mail problems
        // must never fail or delay checkout, and the persisted row is
        // retried on schedule/startup if this attempt fails.
        if (this.outbox) {
          void this.outbox.processOrder(order.id).catch((error: unknown) => {
            console.error('[mail-outbox] Immediate delivery failed:', error);
          });
        }

        return order;
      } catch (error) {
        // Only a unique-constraint hit (the drawn order number) is
        // retryable; every other failure is the customer's real answer.
        if ((error as { code?: string })?.code !== 'P2002' || attempt === 4) {
          throw error;
        }
      }
    }
    // Unreachable: the loop either returns or rethrows on its last pass.
    throw new BadRequestException('ثبت سفارش انجام نشد؛ دوباره تلاش کنید');
  }

  /**
   * Checkout «اعمال کد» preview: validates a code against the basket
   * subtotal the CLIENT reports and returns the تومان it would take
   * off. The amount is advisory only — order creation re-reads the
   * code and re-computes everything from server-side prices, so a
   * forged preview can never change what an order actually charges.
   * A missing and a deactivated code share one generic answer, so the
   * endpoint never reveals which codes exist.
   */
  async validateCoupon(rawCode: string, subtotalRaw?: number) {
    const code = rawCode?.trim();
    if (!code) {
      throw new BadRequestException('کد تخفیف را وارد کنید');
    }
    const subtotalToman = Math.min(
      1_000_000_000,
      Math.max(0, Math.trunc(subtotalRaw ?? 0)),
    );
    const found = await this.prisma.discountCode.findUnique({
      where: { code },
    });
    const problem = couponProblem(found, subtotalToman);
    if (problem || !found) {
      throw new BadRequestException(problem ?? 'کد تخفیف معتبر نیست');
    }
    return {
      code: found.code,
      type: found.type,
      value: found.value,
      discountToman: couponDiscountToman(found, subtotalToman),
    };
  }

  /**
   * Public order tracking. The order number and the tracking code
   * must match the SAME order — the number alone is short and
   * guessable, so the 12-character tracking code acts as the secret
   * (owner decision 2026-12-28: two fields; endpoint throttled to
   * 10/hour/IP). Any mismatch gets one generic 404 so the answer
   * never reveals which field was wrong or whether the order exists.
   */
  async track(dto: TrackOrderDto) {
    const orderNumber = dto.orderNumber.trim().toUpperCase();
    const trackingCode = dto.trackingCode.trim().toUpperCase();
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: { include: { variant: { include: { product: true } } } },
      },
    });
    if (!order || order.trackingCode.toUpperCase() !== trackingCode) {
      throw new NotFoundException(TRACK_ORDER_NOT_FOUND_MESSAGE);
    }
    return {
      orderNumber: order.orderNumber,
      status: order.status,
      createdAt: order.createdAt,
      totalToman: order.totalToman,
      giftAtomizer: order.giftAtomizer,
      items: order.items.map((item) => ({
        nameFa: item.variant.product.nameFa,
        volumeMl: item.variant.volumeMl,
        quantity: item.quantity,
      })),
    };
  }
  /**
   * Orders of the signed-in customer: orders attached to the account
   * plus guest orders placed with the same email (case-insensitive),
   * so a customer who bought as guest still sees the order after
   * signing in with that email. Nobody else's order can match.
   */
  async mine(userId: string, email: string | null) {
    const normalizedEmail = email?.trim().toLowerCase();
    const orders = await this.prisma.order.findMany({
      where: {
        OR: [
          { userId },
          ...(normalizedEmail
            ? [{ customerEmail: { equals: normalizedEmail, mode: 'insensitive' as const } }]
            : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        items: { include: { variant: { include: { product: true } } } },
      },
    });
    return orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      trackingCode: order.trackingCode,
      status: order.status,
      createdAt: order.createdAt,
      totalToman: order.totalToman,
      giftAtomizer: order.giftAtomizer,
      items: order.items.map((item) => ({
        nameFa: item.variant.product.nameFa,
        volumeMl: item.variant.volumeMl,
        quantity: item.quantity,
        packType: item.packType,
        unitPriceToman: item.unitPriceToman,
      })),
    }));
  }
}
