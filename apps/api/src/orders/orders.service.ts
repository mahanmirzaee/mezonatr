import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './orders.dto';
import {
  calculateTotals,
  initialStatusFor,
  paymentMethodForCity,
} from './order-rules';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Guest and signed-in checkout share this path; userId is set when a valid
   * token was presented. Prices and stock are always read server-side.
   */
  async create(dto: CreateOrderDto, userId?: string) {
    const variantIds = dto.items.map((item) => item.variantId);
    const variants = await this.prisma.productVariant.findMany({
      where: { id: { in: variantIds } },
      include: { product: true },
    });
    const byId = new Map(variants.map((variant) => [variant.id, variant]));

    const lines = dto.items.map((item) => {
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

    return this.prisma.$transaction(async (tx) => {
      for (const line of lines) {
        await tx.productVariant.update({
          where: { id: line.variant.id },
          data: { stock: { decrement: line.quantity } },
        });
      }
      return tx.order.create({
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
    });
  }
}
