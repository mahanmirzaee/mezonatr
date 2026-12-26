import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { AdminGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';

export class UpdateVariantDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  priceToman?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}

/**
 * Admin endpoints for prices, stock and orders. The admin panel in the
 * web app (apps/web/app/admin) is built on these; the guard is real and
 * the role is checked against the database.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('orders')
  orders(@Query('skip') skipRaw?: string, @Query('take') takeRaw?: string) {
    // Bounded pagination (review fix): defaults keep the old behaviour,
    // and `take` is clamped so one request cannot pull the whole book.
    // Items carry variant + product names so the panel can show them.
    const skip = Math.max(0, Number.parseInt(skipRaw ?? '0', 10) || 0);
    const take = Math.min(
      200,
      Math.max(1, Number.parseInt(takeRaw ?? '100', 10) || 100),
    );
    return this.prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        items: {
          include: {
            variant: {
              include: { product: { select: { nameFa: true, slug: true } } },
            },
          },
        },
      },
      skip,
      take,
    });
  }

  @Patch('orders/:id/status')
  updateOrderStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.prisma.order.update({
      where: { id },
      data: { status: dto.status },
    });
  }

  @Patch('variants/:id')
  updateVariant(@Param('id') id: string, @Body() dto: UpdateVariantDto) {
    return this.prisma.productVariant.update({
      where: { id },
      data: { priceToman: dto.priceToman, stock: dto.stock },
    });
  }
}
