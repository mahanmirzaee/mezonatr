-- Additive only: new column, new tables, new enum. Nothing is dropped
-- or altered destructively, so existing orders/users/products survive.

-- Explicit «تازه‌ترین‌ها» order (1 = first), independent of seed timing.
ALTER TABLE "Product" ADD COLUMN "newOrder" INTEGER;
CREATE UNIQUE INDEX "Product_newOrder_key" ON "Product"("newOrder");

-- The six newest models, in display order (mirrors catalog-data newOrder).
UPDATE "Product" SET "newOrder" = 1 WHERE "slug" = 'dior-sauvage';
UPDATE "Product" SET "newOrder" = 2 WHERE "slug" = 'by-kilian-angels-share';
UPDATE "Product" SET "newOrder" = 3 WHERE "slug" = 'creed-absolu-aventus';
UPDATE "Product" SET "newOrder" = 4 WHERE "slug" = 'amouage-guidance-46';
UPDATE "Product" SET "newOrder" = 5 WHERE "slug" = 'billie-eilish-eilish';
UPDATE "Product" SET "newOrder" = 6 WHERE "slug" = 'lattafa-yara';

-- Persist-then-send order-notification email.
CREATE TYPE "EmailOutboxStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED');

CREATE TABLE "EmailOutbox" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" "EmailOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailOutbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmailOutbox_orderId_key" ON "EmailOutbox"("orderId");
CREATE INDEX "EmailOutbox_status_nextAttemptAt_idx" ON "EmailOutbox"("status", "nextAttemptAt");

ALTER TABLE "EmailOutbox" ADD CONSTRAINT "EmailOutbox_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Password-reset codes (HMAC only, never the plain code).
CREATE TABLE "PasswordResetCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetCode_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PasswordResetCode_email_createdAt_idx" ON "PasswordResetCode"("email", "createdAt");

ALTER TABLE "PasswordResetCode" ADD CONSTRAINT "PasswordResetCode_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
