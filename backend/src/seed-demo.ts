import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from './app.module.js';
import { DEMO_PASSWORD, seedDemo } from './demo/seed-demo.js';

async function bootstrap() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo accounts share a public password; not in production');
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const added = await seedDemo(app.get(DataSource));
  console.log(
    added
      ? `Demo data added. Sign in as super@pmk.dev, password ${DEMO_PASSWORD}`
      : 'The demo data is already there',
  );
  await app.close();
}

void bootstrap();
