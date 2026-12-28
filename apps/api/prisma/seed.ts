import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Gender, Prisma, PrismaClient } from '@prisma/client';
import { CATALOG, TRAVELLER_NOTE_FA } from './catalog-data';

/**
 * Catalog seed (53 models).
 *
 * Prices for all 53 models were applied with Mahan's approval on
 * 2026-12-26 («آره، قیمت هر ۵۳ مدل را هم بگذار»). First seed sets each
 * variant price from the catalog; re-running the seed only fills a price
 * that is still null and NEVER overwrites a price (or stock) an admin
 * later changed. Products are upserted by slug; nothing (products,
 * orders, users) is ever deleted here.
 */
export interface CatalogItem {
  slug: string;
  nameFa: string;
  nameEn: string;
  brand: string;
  gender: Gender;
  description?: string | null;
  notesTop?: string | null;
  notesHeart?: string | null;
  notesBase?: string | null;
  season?: string | null;
  scentFamily?: string | null;
  keywords?: string | null;
  isBestseller?: boolean;
  isNew?: boolean;
  newOrder?: number;
  stock50?: number;
  stock100?: number;
  price50?: number;
  price100?: number;
  imageUrl?: string | null;
  imageAltUrl?: string | null;
  image50Url?: string | null;
  image100Url?: string | null;
}

const orNull = (value?: string | null): string | null => value?.trim() || null;

/** Legacy combined `notes` string, derived from the three note layers. */
export function combinedNotes(item: CatalogItem): string | null {
  const parts = [item.notesTop, item.notesHeart, item.notesBase]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join('، ') : null;
}

/**
 * Description as stored: the catalog text plus the traveller note appended,
 * so every client (web, future app) shows the note without extra API fields.
 * Idempotent: the note is not appended twice.
 */
export function buildDescription(
  item: CatalogItem,
  travellerNote: string = TRAVELLER_NOTE_FA,
): string | null {
  const base = item.description?.trim() || null;
  const note = travellerNote?.trim() || null;
  if (!note) return base;
  if (!base) return note;
  return base.includes(note) ? base : `${base}\n\n${note}`;
}

/** Product fields written on both create and update (slug/isActive excluded). */
export function buildProductData(
  item: CatalogItem,
  travellerNote: string = TRAVELLER_NOTE_FA,
): Prisma.ProductUpdateInput {
  return {
    nameFa: item.nameFa,
    nameEn: item.nameEn,
    brand: item.brand,
    gender: item.gender,
    description: buildDescription(item, travellerNote),
    notes: combinedNotes(item),
    notesTop: orNull(item.notesTop),
    notesHeart: orNull(item.notesHeart),
    notesBase: orNull(item.notesBase),
    scentFamily: orNull(item.scentFamily),
    keywords: orNull(item.keywords),
    season: orNull(item.season),
    concentration: 'ادو پرفیوم',
    imageUrl: orNull(item.imageUrl),
    imageAltUrl: orNull(item.imageAltUrl),
    image50Url: orNull(item.image50Url),
    image100Url: orNull(item.image100Url),
    isBestseller: item.isBestseller ?? false,
    isNew: item.isNew ?? false,
    // Explicit «تازه‌ترین‌ها» order from the catalog; cast because a
    // stale generated client may not know the column yet.
    ...({ newOrder: item.newOrder ?? null } as Record<string, unknown>),
  } as Prisma.ProductUpdateInput;
}

export function buildProductCreateData(
  item: CatalogItem,
  travellerNote: string = TRAVELLER_NOTE_FA,
): Prisma.ProductCreateInput {
  return { slug: item.slug, ...buildProductData(item, travellerNote) } as Prisma.ProductCreateInput;
}

/** New variants start with the catalog price and stock. */
export function variantCreateData(
  productId: string,
  volumeMl: number,
  stock: number | undefined,
  priceToman: number | undefined,
): Prisma.ProductVariantUncheckedCreateInput {
  return { productId, volumeMl, priceToman: priceToman ?? null, stock: stock ?? 0 };
}

export type VariantSeedAction =
  | { kind: 'create' }
  | { kind: 'fill-price'; priceToman: number }
  | { kind: 'keep' };

/**
 * Re-seed decision for one variant: create when missing; fill the catalog
 * price only when the stored price is still null (e.g. seeded before prices
 * were applied); otherwise keep the stored row exactly as-is, so an
 * admin-changed price and stock survive every re-seed.
 */
export function variantSeedAction(
  existing: { priceToman: number | null } | null,
  catalogPrice: number | undefined,
): VariantSeedAction {
  if (!existing) return { kind: 'create' };
  if (existing.priceToman === null && catalogPrice !== undefined) {
    return { kind: 'fill-price', priceToman: catalogPrice };
  }
  return { kind: 'keep' };
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is missing in apps/api/.env');
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const items = CATALOG as unknown as CatalogItem[];
    let variantCount = 0;
    for (const item of items) {
      const product = await prisma.product.upsert({
        where: { slug: item.slug },
        update: buildProductData(item),
        create: buildProductCreateData(item),
      });
      for (const [volumeMl, stock, price] of [
        [50, item.stock50, item.price50],
        [100, item.stock100, item.price100],
      ] as const) {
        const existing = await prisma.productVariant.findUnique({
          where: { productId_volumeMl: { productId: product.id, volumeMl } },
          select: { id: true, priceToman: true },
        });
        const action = variantSeedAction(existing, price);
        if (action.kind === 'create') {
          await prisma.productVariant.create({
            data: variantCreateData(product.id, volumeMl, stock, price),
          });
        } else if (action.kind === 'fill-price' && existing) {
          await prisma.productVariant.update({
            where: { id: existing.id },
            data: { priceToman: action.priceToman },
          });
        }
        variantCount += 1;
      }
    }
    console.log(
      `Seeded ${items.length} products and ${variantCount} variants ` +
        '(catalog prices set on create / filled when null, admin changes preserved).',
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Guarded so tests can import the pure builders without connecting to a DB.
if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
