import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { ApiKeyGuard, AuthenticatedRequest, RequireApiKey } from '@app/auth';
import { IssuesService } from '@app/issues';
import { EventsRepository } from '@app/events';
import { UpdateIssueStatusDto } from './dto/issue-status.dto';

@Controller('v1/admin/issues')
@UseGuards(ApiKeyGuard)
@RequireApiKey('admin')
export class IssuesAdminController {
  constructor(
    private readonly issues: IssuesService,
    private readonly events: EventsRepository,
  ) {}

  @Get(':id')
  async get(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.issues.findById(req.apiKeyContext!.project.id, id);
  }

  @Patch(':id')
  async patch(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateIssueStatusDto,
  ) {
    return this.issues.setStatus(req.apiKeyContext!.project.id, id, body.status);
  }

  @Get(':id/events')
  async events_for_issue(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ) {
    const projectId = req.apiKeyContext!.project.id;
    const issue = await this.issues.findById(projectId, id);
    const items = await this.events.findRecentForIssue(projectId, issue.fingerprint, Math.min(limit ?? 50, 200));
    return { items };
  }
}
