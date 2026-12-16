import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { UsersService } from './users/users.service.js';
import { Role } from './users/enums/role.enum.js';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const usersService = app.get(UsersService);

  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com';
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';
  const name = process.env.SEED_ADMIN_NAME ?? 'Super Admin';

  const existing = await usersService.findByEmail(email);
  if (existing) {
    console.log(`Super admin already exists: ${email}`);
  } else {
    await usersService.create({
      email,
      password,
      name,
      phone: '0000000000',
      role: Role.SUPER_ADMIN,
    });
    console.log(`Super admin created: ${email}`);
  }

  await app.close();
}

bootstrap();