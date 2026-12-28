import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService, FORGOT_PASSWORD_MESSAGE } from '../src/auth/auth.service';
import { hashPassword, verifyPassword } from '../src/auth/password';
import type { MailProvider } from '../src/notifications/mail-provider';
import { PrismaService } from '../src/prisma/prisma.service';
import type { SmsProvider } from '../src/auth/sms/sms-provider';

/**
 * Password reset by emailed code: correct code resets and signs in,
 * wrong/expired codes are rejected, and the forgot-password answer is
 * identical for known and unknown emails (no account enumeration).
 */
async function setup() {
  const user = {
    id: 'user-1',
    email: 'ali@example.com',
    phone: null,
    name: 'علی',
    role: 'CUSTOMER',
    passwordHash: await hashPassword('old-password-1'),
  };
  const codes: {
    id: string;
    userId: string;
    email: string;
    codeHash: string;
    expiresAt: Date;
    consumedAt: Date | null;
    attempts: number;
    createdAt: Date;
  }[] = [];
  const prisma = {
    user: {
      findUnique: jest.fn(async ({ where }: { where: { email: string } }) =>
        where.email === user.email ? user : null,
      ),
      update: jest.fn(
        async ({ data }: { data: { passwordHash: string } }) => {
          user.passwordHash = data.passwordHash;
          const { passwordHash: _ignored, ...rest } = user;
          return rest;
        },
      ),
    },
    passwordResetCode: {
      create: jest.fn(async ({ data }: { data: (typeof codes)[number] }) => {
        const row = {
          ...data,
          id: `code-${codes.length + 1}`,
          consumedAt: null,
          attempts: 0,
          createdAt: new Date(),
        };
        codes.push(row);
        return row;
      }),
      findFirst: jest.fn(
        async ({ where }: { where: { email: string } }) =>
          [...codes]
            .reverse()
            .find((c) => c.email === where.email && c.consumedAt === null) ?? null,
      ),
      update: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { attempts?: { increment: number }; consumedAt?: Date };
        }) => {
          const row = codes.find((c) => c.id === where.id)!;
          if (data.attempts) row.attempts += data.attempts.increment;
          if (data.consumedAt) row.consumedAt = data.consumedAt;
          return row;
        },
      ),
      updateMany: jest.fn(
        async ({ where }: { where: { email: string } }) => {
          let count = 0;
          for (const row of codes) {
            if (row.email === where.email && row.consumedAt === null) {
              row.consumedAt = new Date();
              count += 1;
            }
          }
          return { count };
        },
      ),
    },
  };
  const emailed: { to: string; subject: string; text: string }[] = [];
  const mail: MailProvider = {
    name: 'smtp',
    enabled: true,
    sendOrderNotification: jest.fn(async () => undefined),
    sendEmail: jest.fn(async (email) => {
      emailed.push(email);
    }),
  };
  const sms = { sendOtp: jest.fn() } as unknown as SmsProvider;
  const jwt = new JwtService({ secret: 'test-secret-for-reset-spec' });
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt,
    sms,
    mail,
  );
  const codeFromEmail = () => {
    const match = emailed.at(-1)?.text.match(/\b(\d{6})\b/);
    if (!match) throw new Error('no code in emailed text');
    return match[1];
  };
  return { service, user, codes, emailed, codeFromEmail };
}

describe('password reset by emailed code', () => {
  it('correct code sets the new password and signs the user in', async () => {
    const { service, user, codeFromEmail } = await setup();
    const answer = await service.forgotPassword({ email: 'ali@example.com' });
    expect(answer).toEqual({ ok: true, message: FORGOT_PASSWORD_MESSAGE });

    const result = await service.resetPassword({
      email: 'ali@example.com',
      code: codeFromEmail(),
      newPassword: 'new-password-2',
    });
    expect(result.user.email).toBe('ali@example.com');
    expect(result.accessToken).toBeTruthy();
    await expect(verifyPassword('new-password-2', user.passwordHash)).resolves.toBe(true);
    await expect(verifyPassword('old-password-1', user.passwordHash)).resolves.toBe(false);
  });

  it('wrong code is rejected and counts an attempt', async () => {
    const { service, codes, codeFromEmail } = await setup();
    await service.forgotPassword({ email: 'ali@example.com' });
    const wrong = codeFromEmail() === '000000' ? '111111' : '000000';
    await expect(
      service.resetPassword({
        email: 'ali@example.com',
        code: wrong,
        newPassword: 'new-password-2',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(codes[0].attempts).toBe(1);
    expect(codes[0].consumedAt).toBeNull();
  });

  it('expired code is rejected', async () => {
    const { service, codes, codeFromEmail } = await setup();
    await service.forgotPassword({ email: 'ali@example.com' });
    codes[0].expiresAt = new Date(Date.now() - 1000);
    await expect(
      service.resetPassword({
        email: 'ali@example.com',
        code: codeFromEmail(),
        newPassword: 'new-password-2',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('unknown email gets the identical answer and no email is sent', async () => {
    const { service, emailed } = await setup();
    const known = await service.forgotPassword({ email: 'ali@example.com' });
    const sentForKnown = emailed.length;
    const unknown = await service.forgotPassword({ email: 'nobody@example.com' });
    expect(unknown).toEqual(known);
    expect(emailed.length).toBe(sentForKnown);
  });

  it('only the HMAC of the code is stored, never the plain code', async () => {
    const { service, codes, codeFromEmail } = await setup();
    await service.forgotPassword({ email: 'ali@example.com' });
    expect(codes[0].codeHash).not.toContain(codeFromEmail());
    expect(codes[0].codeHash).toMatch(/^[0-9a-f]{64}$/);
  });
});
