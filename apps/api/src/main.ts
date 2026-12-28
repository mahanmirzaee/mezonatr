import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  // Security headers (review fix).
  app.use(helmet());
  // credentials: true so the storefront can send the httpOnly session
  // cookie; the origin stays pinned to the configured web origin.
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
    credentials: true,
    // Nest's default method list omits PATCH, which the admin panel
    // needs for order-status and price/stock updates.
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`mezonatr-api listening on http://localhost:${port}`);
}

void bootstrap();
