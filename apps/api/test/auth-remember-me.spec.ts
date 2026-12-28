import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/auth/auth.service';
import {
  REMEMBER_ME_EXPIRES_IN_SECONDS,
  SHORT_SESSION_EXPIRES_IN_SECONDS,
} from '../src/auth/auth.module';
import { hashPassword } from '../src/auth/password';
import { PrismaService } from '../src/prisma/prisma.service';
import type { SmsProvider } from '../src/auth/sms/sms-provider';

/**
 * «مرا به خاطر بسپار»: remember-me stretches BOTH the JWT and the
 * cookie to thirty days; without it the JWT lasts a day and the
 * cookie is a browser-session cookie (cookieMaxAgeMs === null).
 */
async function setup() {
  const user = {
    id: 'user-1',
    email: 'ali@example.com',
    phone: null,
    name: 'علی',
    role: 'CUSTOMER',
    passwordHash: await hashPassword('password-123'),
  };
  const prisma = {
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { email: string } }) =>
          where.email === user.email ? user : null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'user-2',
        phone: null,
        role: 'CUSTOMER',
        ...data,
      })),
    },
  };
  const jwt = new JwtService({ secret: 'test-secret-for-remember-me-spec' });
  const sms = { sendOtp: jest.fn() } as unknown as SmsProvider;
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt,
    sms,
  );
  const lifetimeSeconds = (token: string) => {
    const payload = jwt.decode(token) as { iat: number; exp: number };
    return payload.exp - payload.iat;
  };
  return { service, lifetimeSeconds };
}

describe('remember me (login/register session lifetime)', () => {
  it('rememberMe=true: 30-day token and a 30-day persistent cookie', async () => {
    const { service, lifetimeSeconds } = await setup();
    const result = await service.login({
      email: 'ali@example.com',
      password: 'password-123',
      rememberMe: true,
    });
    expect(lifetimeSeconds(result.accessToken)).toBe(
      REMEMBER_ME_EXPIRES_IN_SECONDS,
    );
    expect(result.cookieMaxAgeMs).toBe(REMEMBER_ME_EXPIRES_IN_SECONDS * 1000);
  });

  it('rememberMe=false: 24-hour token and a session cookie (no maxAge)', async () => {
    const { service, lifetimeSeconds } = await setup();
    const result = await service.login({
      email: 'ali@example.com',
      password: 'password-123',
      rememberMe: false,
    });
    expect(lifetimeSeconds(result.accessToken)).toBe(
      SHORT_SESSION_EXPIRES_IN_SECONDS,
    );
    expect(result.cookieMaxAgeMs).toBeNull();
  });

  it('rememberMe absent behaves like false at login', async () => {
    const { service, lifetimeSeconds } = await setup();
    const result = await service.login({
      email: 'ali@example.com',
      password: 'password-123',
    });
    expect(lifetimeSeconds(result.accessToken)).toBe(
      SHORT_SESSION_EXPIRES_IN_SECONDS,
    );
    expect(result.cookieMaxAgeMs).toBeNull();
  });

  it('register honours rememberMe too', async () => {
    const { service, lifetimeSeconds } = await setup();
    const result = await service.register({
      email: 'new@example.com',
      password: 'password-456',
      rememberMe: true,
    });
    expect(lifetimeSeconds(result.accessToken)).toBe(
      REMEMBER_ME_EXPIRES_IN_SECONDS,
    );
    expect(result.cookieMaxAgeMs).toBe(REMEMBER_ME_EXPIRES_IN_SECONDS * 1000);
  });
});
