import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest, RequireApiKey } from '@app/auth';
import { AlertsService } from '@app/alerts';
import { ListAlertsQueryDto } from './dto/list-alerts.dto';
import { AcknowledgeAlertDto } from './dto/acknowledge-alert.dto';

@Controller('v1/admin/alerts')
@UseGuards(ApiKeyGuard)
@RequireApiKey('admin')
export class AlertsAdminController {
  constructor(private readonly alerts: AlertsService) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest, @Query() q: ListAlertsQueryDto) {
    const projectId = req.apiKeyContext!.project.id;
    const items = await this.alerts.list(projectId, q);
    const nextCursor = items.length === q.limit ? items[items.length - 1]!.triggeredAt.toISOString() : null;
    return { items, nextCursor };
  }

  @Get(':id')
  async get(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.alerts.findById(req.apiKeyContext!.project.id, id);
  }

  @Post(':id/acknowledge')
  async acknowledge(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: AcknowledgeAlertDto,
  ) {
    return this.alerts.acknowledge(req.apiKeyContext!.project.id, id, body.ackedBy ?? null);
  }

  @Post(':id/resolve')
  async resolve(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.alerts.resolve(req.apiKeyContext!.project.id, id);
  }
}
