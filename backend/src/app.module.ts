import { Module } from '@nestjs/common';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { HealthModule } from './health/health.module.js';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
@Module({
  imports: [
    ConfigModule.forRoot({isGlobal:true}),
      TypeOrmModule.forRootAsync({
        inject:[ConfigService],
        useFactory: (config: ConfigService) =>({
          type: 'postgres',
          host: config.get<string>('DB_HOST','localhost'),
          port: config.get<number>('DB_PORT', 5432),
          username: config.get<string>('DB_USERNAME','pm_user'),
          password: config.get<string>('DB_PASSWORD','Myhandle12'),
          database: config.get<string>('DB_NAME','pm_db'),
          autoLoadEntities: true,
          synchronize: true,
          logging: ['error','warn'],
        }),
      }),
    HealthModule,
    UsersModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
