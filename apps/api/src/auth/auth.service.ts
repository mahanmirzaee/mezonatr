import {
  ConflictException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword, verifyPassword } from './password';
import { SMS_PROVIDER, SmsProvider } from './sms/sms-provider';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  RequestOtpDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './auth.dto';
import {
  JWT_EXPIRES_IN_SECONDS,
  REMEMBER_ME_EXPIRES_IN_SECONDS,
  SHORT_SESSION_EXPIRES_IN_SECONDS,
} from './auth.module';
import {
  MAIL_PROVIDER,
  type MailProvider,
} from '../notifications/mail-provider';

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  role: string;
}

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const RESET_TTL_MS = 15 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;

/** Same answer whether the email exists or not (no account enumeration). */
export const FORGOT_PASSWORD_MESSAGE =
  'اگر حسابی با این ایمیل وجود داشته باشد، کد بازیابی به همان ایمیل ارسال شد.';

/**
 * Narrow structural view of the PasswordResetCode delegate (the generated
 * Prisma client can lag the schema on machines that cannot download the
 * engine; after `prisma generate` the real delegate satisfies this).
 */
export interface PasswordResetDelegate {
  create(args: {
    data: { userId: string; email: string; codeHash: string; expiresAt: Date };
  }): Promise<unknown>;
  findFirst(args: {
    where: { email: string; consumedAt: null };
    orderBy: { createdAt: 'desc' };
  }): Promise<{
    id: string;
    userId: string;
    codeHash: string;
    expiresAt: Date;
    attempts: number;
  } | null>;
  update(args: {
    where: { id: string };
    data: { attempts?: { increment: number }; consumedAt?: Date };
  }): Promise<unknown>;
  updateMany(args: {
    where: { email: string; consumedAt: null };
    data: { consumedAt: Date };
  }): Promise<{ count: number }>;
}

function passwordResetDelegate(client: unknown): PasswordResetDelegate {
  return (client as { passwordResetCode: PasswordResetDelegate }).passwordResetCode;
}

/**
 * OTP codes are stored as an HMAC keyed with the server secret (review
 * fix). A plain fast hash of a 6-digit code is brute-forceable in seconds
 * if the database ever leaks; without the server key the stored value
 * cannot be reversed or precomputed.
 */
function hashOtp(phone: string, code: string): string {
  const key =
    process.env.OTP_HASH_SECRET ??
    process.env.JWT_SECRET ??
    'change-me-local-dev-only';
  return createHmac('sha256', key).update(`${phone}:${code}`).digest('hex');
}

function otpHashMatches(stored: string, phone: string, code: string): boolean {
  const expected = Buffer.from(hashOtp(phone, code), 'hex');
  const actual = Buffer.from(stored, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
    @Optional()
    @Inject(MAIL_PROVIDER)
    private readonly mail?: MailProvider,
  ) {}

  /**
   * Issue a session token. `rememberMe` comes from the login/register
   * forms; the other flows (reset, OTP) leave it undefined and keep the
   * module-default lifetime, exactly as before.
   * - true: 30-day token + persistent cookie of the same length.
   * - false: 24-hour token + browser-session cookie (no maxAge).
   * The returned cookieMaxAgeMs is null precisely when the cookie must
   * be a session cookie; the controller mirrors it verbatim.
   */
  private async issueToken(
    user: AuthUser,
    rememberMe?: boolean,
  ): Promise<{ accessToken: string; user: AuthUser; cookieMaxAgeMs: number | null }> {
    const payload = {
      sub: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };
    if (rememberMe === undefined) {
      const accessToken = await this.jwt.signAsync(payload);
      return {
        accessToken,
        user,
        cookieMaxAgeMs: JWT_EXPIRES_IN_SECONDS * 1000,
      };
    }
    const expiresIn = rememberMe
      ? REMEMBER_ME_EXPIRES_IN_SECONDS
      : SHORT_SESSION_EXPIRES_IN_SECONDS;
    const accessToken = await this.jwt.signAsync(payload, { expiresIn });
    return {
      accessToken,
      user,
      cookieMaxAgeMs: rememberMe ? expiresIn * 1000 : null,
    };
  }

  // --- Email login: test path until the SMS panel exists ---

  async register(
    dto: RegisterDto,
  ): Promise<{ accessToken: string; user: AuthUser; cookieMaxAgeMs: number | null }> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('این ایمیل قبلاً ثبت شده است');
    const user = await this.prisma.user.create({
      data: { email, name: dto.name?.trim() || null, passwordHash: await hashPassword(dto.password) },
      select: { id: true, email: true, phone: true, name: true, role: true },
    });
    return this.issueToken(user, dto.rememberMe ?? false);
  }

  async login(
    dto: LoginDto,
  ): Promise<{ accessToken: string; user: AuthUser; cookieMaxAgeMs: number | null }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash || !(await verifyPassword(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('ایمیل یا رمز عبور درست نیست');
    }
    return this.issueToken(
      {
        id: user.id,
        email: user.email,
        phone: user.phone,
        name: user.name,
        role: user.role,
      },
      dto.rememberMe ?? false,
    );
  }

  /** Fresh user record for the session-restore endpoint. */
  async me(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, phone: true, name: true, role: true },
    });
    if (!user) throw new UnauthorizedException('نشست شما معتبر نیست؛ دوباره وارد شوید');
    return user;
  }

  // --- Password reset by emailed code ---

  /**
   * Always answers the same, whether the email is registered or not, so
   * the endpoint cannot be used to probe which emails have accounts.
   * The code is stored only as an HMAC and expires in 15 minutes.
   */
  async forgotPassword(
    dto: ForgotPasswordDto,
  ): Promise<{ ok: true; message: string }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user?.passwordHash) {
      const code = String(randomInt(100000, 1000000));
      const delegate = passwordResetDelegate(this.prisma);
      // Invalidate any earlier unconsumed codes for this email.
      await delegate.updateMany({
        where: { email, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await delegate.create({
        data: {
          userId: user.id,
          email,
          codeHash: hashOtp(email, code),
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
        },
      });
      if (this.mail?.enabled) {
        try {
          await this.mail.sendEmail({
            to: email,
            subject: 'کد بازیابی رمز عبور — مزون عطر',
            text: [
              'برای تعیین رمز عبور تازه در فروشگاه مزون عطر، این کد را وارد کنید:',
              '',
              code,
              '',
              'این کد پانزده دقیقه اعتبار دارد. اگر شما درخواست بازیابی نداده‌اید، این ایمیل را نادیده بگیرید.',
            ].join('\n'),
          });
        } catch (error) {
          // Same outward answer either way; the failure is only logged.
          console.error('[auth] Password-reset email failed:', error);
        }
      } else {
        console.warn(
          '[auth] Password reset requested but mail is not configured; code was not emailed.',
        );
      }
    }
    return { ok: true, message: FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(
    dto: ResetPasswordDto,
  ): Promise<{ accessToken: string; user: AuthUser; cookieMaxAgeMs: number | null }> {
    const email = dto.email.trim().toLowerCase();
    const delegate = passwordResetDelegate(this.prisma);
    const record = await delegate.findFirst({
      where: { email, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!record || record.expiresAt < new Date() || record.attempts >= RESET_MAX_ATTEMPTS) {
      throw new UnauthorizedException('کد بازیابی معتبر نیست یا منقضی شده است');
    }
    if (!otpHashMatches(record.codeHash, email, dto.code)) {
      await delegate.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('کد بازیابی درست نیست');
    }
    await delegate.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    const user = await this.prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash: await hashPassword(dto.newPassword) },
      select: { id: true, email: true, phone: true, name: true, role: true },
    });
    return this.issueToken(user);
  }

  // --- SMS OTP login: designed and wired, sending disabled until panel setup ---

  async requestOtp(dto: RequestOtpDto): Promise<{ sent: true }> {
    const code = String(randomInt(100000, 1000000));
    // Send first: with the disabled provider this throws honestly and no
    // orphan OTP row is stored for a code the customer never received.
    await this.sms.sendOtp(dto.phone, code);
    await this.prisma.otpCode.create({
      data: {
        phone: dto.phone,
        codeHash: hashOtp(dto.phone, code),
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });
    return { sent: true };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<{ accessToken: string; user: AuthUser; cookieMaxAgeMs: number | null }> {
    const record = await this.prisma.otpCode.findFirst({
      where: { phone: dto.phone, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!record || record.expiresAt < new Date() || record.attempts >= OTP_MAX_ATTEMPTS) {
      throw new UnauthorizedException('کد تأیید معتبر نیست یا منقضی شده است');
    }
    if (!otpHashMatches(record.codeHash, dto.phone, dto.code)) {
      await this.prisma.otpCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('کد تأیید درست نیست');
    }
    await this.prisma.otpCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    const user = await this.prisma.user.upsert({
      where: { phone: dto.phone },
      update: {},
      create: { phone: dto.phone },
      select: { id: true, email: true, phone: true, name: true, role: true },
    });
    return this.issueToken(user);
  }
}
