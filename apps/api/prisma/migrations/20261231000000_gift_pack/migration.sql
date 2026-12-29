-- Gift pack: an order can ship to a gift recipient instead of the
-- buyer, packed without invoice/prices. Additive only: the flag and the
-- sender-name visibility default safely, recipient fields stay nullable
-- (required only for gift orders, enforced by the API), so existing
-- orders are untouched.

ALTER TABLE "Order" ADD COLUMN "isGift" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Order" ADD COLUMN "giftRecipientName" TEXT;
ALTER TABLE "Order" ADD COLUMN "giftRecipientPhone" TEXT;
ALTER TABLE "Order" ADD COLUMN "giftRecipientCity" TEXT;
ALTER TABLE "Order" ADD COLUMN "giftRecipientAddress" TEXT;
ALTER TABLE "Order" ADD COLUMN "giftMessage" TEXT;
ALTER TABLE "Order" ADD COLUMN "giftShowSenderName" BOOLEAN NOT NULL DEFAULT true;
