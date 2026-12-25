import { Body, Controller, Post, Req } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthedRequest, JwtPayload } from '../auth/jwt-auth.guard';
import { CreateOrderDto } from './orders.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly jwt: JwtService,
  ) {}

  /** Guest checkout works; a valid Bearer token attaches the order to the user. */
  @Post()
  async create(@Body() dto: CreateOrderDto, @Req() req: AuthedRequest) {
    let userId: string | undefined;
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      try {
        const payload = await this.jwt.verifyAsync<JwtPayload>(
          header.slice('Bearer '.length),
        );
        userId = payload.sub;
      } catch {
        userId = undefined;
      }
    }
    return this.orders.create(dto, userId);
  }
}
