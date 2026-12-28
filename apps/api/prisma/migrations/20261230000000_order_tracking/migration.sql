-- Customer order tracking: short order number + random tracking code +
-- the email the order can be looked up with. Additive: the new columns
-- are added nullable, existing orders are backfilled, and only then is
-- NOT NULL applied, so no existing order is lost or broken.

ALTER TABLE "Order" ADD COLUMN "orderNumber" TEXT;
ALTER TABLE "Order" ADD COLUMN "trackingCode" TEXT;
ALTER TABLE "Order" ADD COLUMN "customerEmail" TEXT;

-- Backfill order numbers in creation order: MZ-100001, MZ-100002, …
WITH numbered AS (
    SELECT "id", ROW_NUMBER() OVER (ORDER BY "createdAt", "id") AS rn
    FROM "Order"
)
UPDATE "Order" AS o
SET "orderNumber" = 'MZ-' || (100000 + n.rn)::text
FROM numbered AS n
WHERE o."id" = n."id";

-- Backfill tracking codes from a hash of the row id (12 hex chars,
-- uppercased). New orders get codes from a safe alphanumeric alphabet.
UPDATE "Order"
SET "trackingCode" = UPPER(SUBSTRING(MD5("id" || RANDOM()::text) FROM 1 FOR 12))
WHERE "trackingCode" IS NULL;

ALTER TABLE "Order" ALTER COLUMN "orderNumber" SET NOT NULL;
ALTER TABLE "Order" ALTER COLUMN "trackingCode" SET NOT NULL;

CREATE UNIQUE INDEX "Order_orderNumber_key" ON "Order"("orderNumber");
