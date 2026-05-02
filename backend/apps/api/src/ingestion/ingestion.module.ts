import { Module } from '@nestjs/common';
import { AuthModule } from '@app/auth';
import { QueueModule } from '@app/queue';
import { RedactionModule } from '@app/redaction';
import { IngestionController } from './ingestion.controller';

@Module({
  imports: [AuthModule, QueueModule, RedactionModule],
  controllers: [IngestionController],
})
export class IngestionModule {}
