import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, Min } from 'class-validator';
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

/**
 * Admin placeholder: guarded endpoints for prices, stock and orders.
 * The admin UI comes in a later round; the guard and data paths are real.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('orders')
  orders(@Query('skip') skipRaw?: string, @Query('take') takeRaw?: string) {
    // Bounded pagination (review fix): defaults keep the old behaviour,
    // and `take` is clamped so one request cannot pull the whole book.
    const skip = Math.max(0, Number.parseInt(skipRaw ?? '0', 10) || 0);
    const take = Math.min(
      200,
      Math.max(1, Number.parseInt(takeRaw ?? '100', 10) || 100),
    );
    return this.prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      include: { items: true },
      skip,
      take,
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
