-- Discount codes grow up: typed value (percent OR fixed تومان), an
-- optional minimum order and an optional usage cap with a counter.
-- Existing codes were percent-only, so `value` is backfilled from the
-- legacy `percent` column, which stays in place (mirrored on writes).
CREATE TYPE "DiscountCodeType" AS ENUM ('PERCENT', 'FIXED');

ALTER TABLE "DiscountCode" ADD COLUMN "type" "DiscountCodeType" NOT NULL DEFAULT 'PERCENT';
ALTER TABLE "DiscountCode" ADD COLUMN "value" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "DiscountCode" ADD COLUMN "minOrderToman" INTEGER;
ALTER TABLE "DiscountCode" ADD COLUMN "maxUses" INTEGER;
ALTER TABLE "DiscountCode" ADD COLUMN "usedCount" INTEGER NOT NULL DEFAULT 0;

UPDATE "DiscountCode" SET "value" = "percent";

-- Manual «ناموجود» override per product (admin toggle). Default false
-- keeps every product exactly as available as its stock says today.
ALTER TABLE "Product" ADD COLUMN "manualOutOfStock" BOOLEAN NOT NULL DEFAULT false;

-- First-party pageviews for the admin visitor analytics: random
-- session id + path only. No IP, no user agent, no fingerprinting.
CREATE TABLE "PageView" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PageView_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PageView_createdAt_idx" ON "PageView"("createdAt");
CREATE INDEX "PageView_sessionId_createdAt_idx" ON "PageView"("sessionId", "createdAt");
