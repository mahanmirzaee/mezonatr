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
import { CreateOrderDto, TrackOrderDto } from './orders.dto';
import {
  calculateTotals,
  generateOrderNumber,
  generateTrackingCode,
  initialStatusFor,
  paymentMethodForCity,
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
    // Merge duplicate lines for the same variant so stock is checked and
    // decremented against the TOTAL quantity, not line by line.
    const quantityByVariant = new Map<string, number>();
    for (const item of dto.items) {
      quantityByVariant.set(
        item.variantId,
        (quantityByVariant.get(item.variantId) ?? 0) + item.quantity,
      );
    }
    const mergedItems = [...quantityByVariant.entries()].map(
      ([variantId, quantity]) => ({ variantId, quantity }),
    );

    const variantIds = mergedItems.map((item) => item.variantId);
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
      if (variant.stock < item.quantity) {
        throw new BadRequestException(`موجودی «${variant.product.nameFa}» کافی نیست`);
      }
      return { variant, quantity: item.quantity, unitPriceToman: variant.priceToman };
    });

    let discountPercent = 0;
    if (dto.discountCode) {
      const code = await this.prisma.discountCode.findUnique({
        where: { code: dto.discountCode.trim() },
      });
      if (!code || !code.isActive || (code.expiresAt && code.expiresAt < new Date())) {
        throw new BadRequestException('کد تخفیف معتبر نیست');
      }
      discountPercent = code.percent;
    }

    const totals = calculateTotals(lines, discountPercent);
    const paymentMethod = paymentMethodForCity(dto.city);
    const customerEmail = await this.resolveCustomerEmail(dto, userId);

    // The order number is short and human-friendly, so two checkouts can
    // draw the same one. The unique constraint turns that into a P2002
    // inside the transaction; the whole attempt rolls back (stock
    // decrements included) and we simply draw a fresh number and retry.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const orderNumber = generateOrderNumber();
      const trackingCode = generateTrackingCode();
      try {
        const order = await this.prisma.$transaction(async (tx) => {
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
              discountCode: dto.discountCode,
              orderNumber,
              trackingCode,
              customerEmail,
              items: {
                create: lines.map((line) => ({
                  variantId: line.variant.id,
                  quantity: line.quantity,
                  unitPriceToman: line.unitPriceToman,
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
              lines: lines.map((line) => ({
                nameFa: line.variant.product.nameFa,
                volumeMl: line.variant.volumeMl,
                quantity: line.quantity,
                unitPriceToman: line.unitPriceToman,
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
   * Public order tracking. All three credentials must match the SAME
   * order — the number alone is short and guessable, the tracking code
   * alone could leak, and the email alone proves nothing. Any mismatch
   * gets one generic 404 so the answer never reveals which field was
   * wrong or whether the order exists at all.
   */
  async track(dto: TrackOrderDto) {
    const orderNumber = dto.orderNumber.trim().toUpperCase();
    const email = dto.email.trim().toLowerCase();
    const trackingCode = dto.trackingCode.trim().toUpperCase();
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: { include: { variant: { include: { product: true } } } },
      },
    });
    if (
      !order ||
      order.trackingCode.toUpperCase() !== trackingCode ||
      (order.customerEmail ?? '').toLowerCase() !== email
    ) {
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
}
