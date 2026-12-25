import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Gender, PrismaClient } from '@prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is missing in apps/api/.env');
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/**
 * Catalog seed SHAPE only.
 *
 * The 51-model catalog import is the next round with Mahan, and prices are
 * intentionally not seeded yet («فعلاً قیمت‌ها را روی سایت نگذار», 2026-12-25).
 * Each item below becomes one Product with 50ml and 100ml variants whose
 * priceToman stays null («قیمت به‌زودی», not orderable) until prices are
 * entered through the admin path.
 */
interface CatalogSeedItem {
  slug: string;
  nameFa: string;
  nameEn: string;
  brand: string;
  gender: Gender;
  notes?: string;
  season?: string;
  isBestseller?: boolean;
  isNew?: boolean;
}

const catalog: CatalogSeedItem[] = [
  // Next round: fill with the confirmed 51 models (names/gender only here).
];

async function main(): Promise<void> {
  for (const item of catalog) {
    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      update: { ...item },
      create: { ...item },
    });
    for (const volumeMl of [50, 100]) {
      await prisma.productVariant.upsert({
        where: { productId_volumeMl: { productId: product.id, volumeMl } },
        update: {},
        create: { productId: product.id, volumeMl, priceToman: null, stock: 0 },
      });
    }
  }
  console.log(`Seeded ${catalog.length} products (prices intentionally left empty).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
