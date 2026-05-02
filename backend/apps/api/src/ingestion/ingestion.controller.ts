import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiKeyGuard, AuthenticatedRequest, RequireApiKey } from '@app/auth';
import { RedactionService } from '@app/redaction';
import { QueueService, EventProcessJobPayload } from '@app/queue';
import { EventBatchDto } from './dto/event-batch.dto';
import { EventDto } from './dto/event.dto';

@Controller({ path: 'v1/events', version: undefined })
@UseGuards(ApiKeyGuard)
@RequireApiKey('ingest')
export class IngestionController {
  constructor(
    private readonly queue: QueueService,
    private readonly redaction: RedactionService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  async ingestSingle(@Req() req: AuthenticatedRequest, @Body() body: EventDto): Promise<{ accepted: number }> {
    return this.ingestBatch(req, { events: [body] } as EventBatchDto);
  }

  @Post('batch')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async ingestBatch(
    @Req() req: AuthenticatedRequest,
    @Body() body: EventBatchDto,
  ): Promise<{ accepted: number }> {
    const projectId = req.apiKeyContext!.project.id;
    const now = new Date().toISOString();

    let accepted = 0;
    await Promise.all(
      body.events.map(async (e) => {
        const payload: EventProcessJobPayload = {
          projectId,
          environmentName: e.environment,
          releaseVersion: e.release,
          releaseCommitSha: e.commitSha,
          clientEventId: e.clientEventId,
          receivedAt: e.occurredAt ?? now,
          type: e.type,
          level: e.level ?? 'error',
          errorType: e.errorType ?? null,
          message: e.message,
          stack: e.stack,
          requestContext: e.requestContext,
          redactedPayload: this.redaction.redact(e.payload ?? {}) as Record<string, unknown>,
        };
        await this.queue.enqueueEventProcess(payload);
        accepted += 1;
      }),
    );

    return { accepted };
  }
}
