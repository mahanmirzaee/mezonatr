import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

/**
 * Promote an existing user to ADMIN by email (review fix: there was no
 * supported way to create the first admin).
 *
 * Usage: npm run admin:promote -w @mezonatr/api -- owner@example.com
 *
 * The user must already exist (register normally first). This script only
 * changes the role in the database; it never creates accounts or sets
 * passwords.
 */
async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    throw new Error('Usage: admin:promote <email>');
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is missing in apps/api/.env');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const user = await prisma.user.update({
      where: { email },
      data: { role: 'ADMIN' },
      select: { id: true, email: true, role: true },
    });
    console.log(`Promoted ${user.email} to ${user.role} (id ${user.id}).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
