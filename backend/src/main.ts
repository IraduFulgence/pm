import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  // Comma-separated list of frontend addresses
  const origins = app
    .get(ConfigService)
    .get<string>('CORS_ORIGIN', 'https://pmk-blush.vercel.app/');
  app.enableCors({ origin: origins.split(',').map((o) => o.trim()) });

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
