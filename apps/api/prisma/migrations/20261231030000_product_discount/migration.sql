-- Admin-set product discount percent (0-90). Existing products start
-- at 0 = no discount; prices are computed from it at read/charge time.
ALTER TABLE "Product" ADD COLUMN "discountPercent" INTEGER NOT NULL DEFAULT 0;
