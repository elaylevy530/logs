import { Module } from '@nestjs/common';
import { AuthModule } from '@app/auth';
import { AlertsModule } from '@app/alerts';
import { IssuesModule } from '@app/issues';
import { EventsModule } from '@app/events';
import { AlertsAdminController } from './alerts.controller';
import { IssuesAdminController } from './issues.controller';

@Module({
  imports: [AuthModule, AlertsModule, IssuesModule, EventsModule],
  controllers: [AlertsAdminController, IssuesAdminController],
})
export class AdminModule {}
