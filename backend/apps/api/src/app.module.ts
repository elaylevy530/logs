import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from '@app/database';
import { ProjectsModule } from '@app/projects';
import { AuthModule } from '@app/auth';
import { EventsModule } from '@app/events';
import { IssuesModule } from '@app/issues';
import { AlertsModule } from '@app/alerts';
import { QueueModule } from '@app/queue';
import { RedactionModule } from '@app/redaction';
import { IngestionModule } from './ingestion/ingestion.module';
import { AdminModule } from './admin/admin.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }]),
    DatabaseModule,
    ProjectsModule,
    AuthModule,
    EventsModule,
    IssuesModule,
    AlertsModule,
    QueueModule,
    RedactionModule,
    IngestionModule,
    AdminModule,
    HealthModule,
  ],
})
export class AppModule {}
