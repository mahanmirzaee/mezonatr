import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  email: string | null;
  phone: string | null;
  role: string;
}

export type AuthedRequest = Request & { user?: JwtPayload };

/** Name of the httpOnly session cookie set by the auth controller. */
export const SESSION_COOKIE = 'mezonatr_session';

/** Read one cookie from the raw Cookie header (no extra dependency). */
export function cookieValue(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        // Malformed percent-encoding in a cookie must read as "no
        // session" (clean 401), never as a 500.
        return undefined;
      }
    }
  }
  return undefined;
}

/**
 * Extract the session token from the request: the httpOnly cookie first
 * (the storefront's normal path), then a Bearer header (API clients and
 * backward compatibility).
 */
export function sessionToken(req: Request): string | undefined {
  const fromCookie = cookieValue(req, SESSION_COOKIE);
  if (fromCookie) return fromCookie;
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice('Bearer '.length);
  return undefined;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = sessionToken(req);
    if (!token) {
      throw new UnauthorizedException('وارد حساب کاربری نشده‌اید');
    }
    try {
      req.user = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('نشست شما معتبر نیست؛ دوباره وارد شوید');
    }
    return true;
  }
}

/**
 * Admin-only guard (review fix). The role is read from the DATABASE, not
 * from the token: a demoted admin's old token stops working immediately
 * instead of staying valid until the token expires.
 */
@Injectable()
export class AdminGuard extends JwtAuthGuard {
  constructor(
    jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {
    super(jwt);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.prisma.user.findUnique({
      where: { id: req.user?.sub },
      select: { role: true },
    });
    if (!user || user.role !== 'ADMIN') {
      throw new ForbiddenException('دسترسی مدیریت ندارید');
    }
    return true;
  }
}
