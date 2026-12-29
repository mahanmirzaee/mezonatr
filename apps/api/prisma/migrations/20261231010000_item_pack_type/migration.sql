-- Per-item pack choice: on the product page the customer picks a
-- regular or a gift pack for each item, so the pack lives on the
-- order LINE (the same variant can appear once per pack). The
-- order-level gift flag is derived from the lines by the API.
-- Additive only: existing order items become REGULAR, which matches
-- how they were packed.

CREATE TYPE "PackType" AS ENUM ('REGULAR', 'GIFT');

ALTER TABLE "OrderItem" ADD COLUMN "packType" "PackType" NOT NULL DEFAULT 'REGULAR';
