import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivitiesModule } from '../activities/activities.module.js';
import { Phase } from './entities/phase.entity.js';
import { PhasesController } from './phases.controller.js';
import { PhasesService } from './phases.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Phase]), ActivitiesModule],
  controllers: [PhasesController],
  providers: [PhasesService],
  exports: [PhasesService],
})
export class PhasesModule {}
