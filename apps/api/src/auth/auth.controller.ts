import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService, AuthUser } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  RequestOtpDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './auth.dto';
import {
  AuthedRequest,
  JwtAuthGuard,
  SESSION_COOKIE,
} from './jwt-auth.guard';

interface AuthResult {
  accessToken: string;
  user: AuthUser;
  /** Null means a browser-session cookie: no maxAge is set at all. */
  cookieMaxAgeMs: number | null;
}

/**
 * Auth endpoints (review fixes):
 * - The session token is set ONLY as an httpOnly cookie and is never
 *   returned in the JSON body, so page scripts can never read it.
 * - Credential endpoints are rate-limited per client (see @Throttle).
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private setSessionCookie(res: Response, auth: AuthResult): void {
    res.cookie(SESSION_COOKIE, auth.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      // «مرا به خاطر بسپار» unchecked arrives as null: omit maxAge so
      // the browser drops the cookie when the session ends.
      ...(auth.cookieMaxAgeMs === null
        ? {}
        : { maxAge: auth.cookieMaxAgeMs }),
    });
  }

  private async withCookie(
    res: Response,
    result: Promise<AuthResult>,
  ): Promise<{ user: AuthUser }> {
    const auth = await result;
    this.setSessionCookie(res, auth);
    // Cookie only: the token itself never leaves in the response body.
    return { user: auth.user };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    return this.withCookie(res, this.auth.register(dto));
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.withCookie(res, this.auth.login(dto));
  }

  /** Forgot password: emails a reset code; answer never reveals accounts. */
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  /** Reset password with the emailed code; signs the user in on success. */
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Post('reset-password')
  resetPassword(
    @Body() dto: ResetPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.withCookie(res, this.auth.resetPassword(dto));
  }

  /** SMS OTP request. Returns 503 honestly until the SMS panel exists. */
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('otp/request')
  requestOtp(@Body() dto: RequestOtpDto) {
    return this.auth.requestOtp(dto);
  }

  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @Post('otp/verify')
  verifyOtp(@Body() dto: VerifyOtpDto, @Res({ passthrough: true }) res: Response) {
    return this.withCookie(res, this.auth.verifyOtp(dto));
  }

  /** Current session user, for restoring the storefront session on load. */
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: AuthedRequest): Promise<AuthUser> {
    return this.auth.me(req.user!.sub);
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response): { ok: true } {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  }
}
