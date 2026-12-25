import { Injectable, NotFoundException } from '@nestjs/common';
import { Gender, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface ListProductsQuery {
  gender?: string;
  search?: string;
  bestseller?: string;
  isNew?: string;
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListProductsQuery) {
    const where: Prisma.ProductWhereInput = { isActive: true };

    // Unisex models appear in the men's and women's sections too.
    if (query.gender === 'MEN') where.gender = { in: [Gender.MEN, Gender.UNISEX] };
    else if (query.gender === 'WOMEN') where.gender = { in: [Gender.WOMEN, Gender.UNISEX] };
    else if (query.gender === 'UNISEX') where.gender = Gender.UNISEX;

    if (query.bestseller === 'true') where.isBestseller = true;
    if (query.isNew === 'true') where.isNew = true;

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { nameFa: { contains: term, mode: 'insensitive' } },
        { nameEn: { contains: term, mode: 'insensitive' } },
        { brand: { contains: term, mode: 'insensitive' } },
      ];
    }

    return this.prisma.product.findMany({
      where,
      include: { variants: { orderBy: { volumeMl: 'asc' } } },
      orderBy: [{ isBestseller: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async detail(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true },
      include: { variants: { orderBy: { volumeMl: 'asc' } } },
    });
    if (!product) throw new NotFoundException('این محصول پیدا نشد');
    return product;
  }
}
