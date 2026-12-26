-- Catalog/design fields for the مزون عطر storefront (2026-12-27).
-- Additive only: applies cleanly after the initial schema migration
-- (20261226180048_npm_run_db_seed, applied on Mahan's laptop).
-- No prices are touched; priceToman stays null until entered via admin.

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "concentration" TEXT NOT NULL DEFAULT 'ادو پرفیوم',
ADD COLUMN "imageAltUrl" TEXT,
ADD COLUMN "keywords" TEXT,
ADD COLUMN "notesBase" TEXT,
ADD COLUMN "notesHeart" TEXT,
ADD COLUMN "notesTop" TEXT,
ADD COLUMN "scentFamily" TEXT;

-- CreateIndex
CREATE INDEX "Product_scentFamily_idx" ON "Product"("scentFamily");

-- CreateIndex
CREATE INDEX "Product_isActive_isBestseller_idx" ON "Product"("isActive", "isBestseller");

-- CreateIndex
CREATE INDEX "Product_isActive_isNew_idx" ON "Product"("isActive", "isNew");
