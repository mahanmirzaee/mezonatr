import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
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
  orders() {
    return this.prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      include: { items: true },
      take: 100,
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
