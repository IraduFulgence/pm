import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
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
    await app.get(DataSource).transaction((em) =>
      usersService.insert(em, {
        email,
        password,
        name,
        role: Role.SUPER_ADMIN,
        orgId: null,
      }),
    );
    console.log(`Super admin created: ${email}`);
  }

  await app.close();
}

void bootstrap();
