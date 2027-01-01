import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import {
  JwtAuthGuard,
  sessionToken,
  type AuthedRequest,
  type JwtPayload,
} from '../auth/jwt-auth.guard';
import { CreateOrderDto, TrackOrderDto, ValidateCouponDto } from './orders.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Guest checkout works; a valid session (httpOnly cookie or Bearer
   * token) attaches the order to the user. Rate-limited (review fix) so
   * scripted fake orders cannot drain stock or flood the order book.
   */
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post()
  async create(@Body() dto: CreateOrderDto, @Req() req: AuthedRequest) {
    let userId: string | undefined;
    const token = sessionToken(req);
    if (token) {
      try {
        const payload = await this.jwt.verifyAsync<JwtPayload>(token);
        userId = payload.sub;
      } catch {
        userId = undefined;
      }
    }
    return this.orders.create(dto, userId);
  }

  /**
   * Customer order tracking: order number + email + tracking code must
   * all match one order. Tightly throttled because the order number is
   * short; the service answers one generic 404 for every mismatch.
   */
  /** Signed-in customer's own orders (incl. guest orders by email). */
  @UseGuards(JwtAuthGuard)
  @Get('mine')
  mine(@Req() req: AuthedRequest) {
    return this.orders.mine(req.user!.sub, req.user!.email);
  }

  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @Post('track')
  track(@Body() dto: TrackOrderDto) {
    return this.orders.track(dto);
  }

  /**
   * «اعمال کد» at checkout: validates a discount code and previews
   * its تومان value. Throttled so the endpoint cannot be used to
   * brute-force code names; missing and deactivated codes share one
   * generic error either way.
   */
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  @Post('validate-coupon')
  validateCoupon(@Body() dto: ValidateCouponDto) {
    return this.orders.validateCoupon(dto.code, dto.subtotalToman);
  }
}
