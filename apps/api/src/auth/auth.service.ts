import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword, verifyPassword } from './password';
import { SMS_PROVIDER, SmsProvider } from './sms/sms-provider';
import { LoginDto, RegisterDto, RequestOtpDto, VerifyOtpDto } from './auth.dto';

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  role: string;
}

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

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
  ) {}

  private async issueToken(user: AuthUser): Promise<{ accessToken: string; user: AuthUser }> {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
    });
    return { accessToken, user };
  }

  // --- Email login: test path until the SMS panel exists ---

  async register(dto: RegisterDto): Promise<{ accessToken: string; user: AuthUser }> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('این ایمیل قبلاً ثبت شده است');
    const user = await this.prisma.user.create({
      data: { email, name: dto.name, passwordHash: await hashPassword(dto.password) },
      select: { id: true, email: true, phone: true, name: true, role: true },
    });
    return this.issueToken(user);
  }

  async login(dto: LoginDto): Promise<{ accessToken: string; user: AuthUser }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash || !(await verifyPassword(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('ایمیل یا رمز عبور درست نیست');
    }
    return this.issueToken({
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      role: user.role,
    });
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

  async verifyOtp(dto: VerifyOtpDto): Promise<{ accessToken: string; user: AuthUser }> {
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
