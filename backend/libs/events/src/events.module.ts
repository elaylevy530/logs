import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEntity } from './entities/event.entity';
import { EventsRepository } from './events.repository';

@Module({
  imports: [TypeOrmModule.forFeature([EventEntity])],
  providers: [EventsRepository],
  exports: [EventsRepository, TypeOrmModule],
})
export class EventsModule {}
