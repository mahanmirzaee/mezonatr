import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  JwtAuthGuard,
  type AuthedRequest,
} from '../auth/jwt-auth.guard';
import { CreateReviewDto } from './reviews.dto';
import { ReviewsService } from './reviews.service';

/**
 * Product reviews. Reading is public (APPROVED reviews only — the
 * service filters); writing needs a session and is rate-limited so a
 * script cannot flood the moderation queue.
 */
@Controller('products/:slug/reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  list(@Param('slug') slug: string) {
    return this.reviews.listPublic(slug);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  mine(@Param('slug') slug: string, @Req() req: AuthedRequest) {
    return this.reviews.mine(req.user!.sub, slug);
  }

  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @Post()
  @UseGuards(JwtAuthGuard)
  submit(
    @Param('slug') slug: string,
    @Body() dto: CreateReviewDto,
    @Req() req: AuthedRequest,
  ) {
    return this.reviews.submit(req.user!.sub, slug, dto);
  }
}
