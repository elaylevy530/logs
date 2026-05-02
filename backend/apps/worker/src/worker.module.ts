import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '@app/database';
import { ProjectsModule } from '@app/projects';
import { EventsModule } from '@app/events';
import { IssuesModule } from '@app/issues';
import { AlertsModule } from '@app/alerts';
import { SeverityModule } from '@app/severity';
import { QueueModule } from '@app/queue';
import { RedactionModule } from '@app/redaction';
import { EventProcessor } from './processors/event.processor';
import { IssueScoreProcessor } from './processors/issue-score.processor';
import { AlertEvaluateProcessor } from './processors/alert-evaluate.processor';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    ProjectsModule,
    EventsModule,
    IssuesModule,
    AlertsModule,
    SeverityModule,
    QueueModule,
    RedactionModule,
  ],
  providers: [EventProcessor, IssueScoreProcessor, AlertEvaluateProcessor],
})
export class WorkerModule {}
