import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConnectionOptions, Job, Worker } from 'bullmq';
import {
  EventProcessJobPayload,
  QUEUE_CONNECTION_TOKEN,
  QUEUE_EVENT_PROCESS,
  QueueService,
} from '@app/queue';
import { ProjectsService } from '@app/projects';
import { EventsRepository } from '@app/events';
import { FingerprintService, IssuesService } from '@app/issues';
import { RedactionService } from '@app/redaction';

@Injectable()
export class EventProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventProcessor.name);
  private worker?: Worker<EventProcessJobPayload>;

  constructor(
    @Inject(QUEUE_CONNECTION_TOKEN) private readonly connection: ConnectionOptions,
    private readonly projects: ProjectsService,
    private readonly issues: IssuesService,
    private readonly events: EventsRepository,
    private readonly fingerprinter: FingerprintService,
    private readonly redactor: RedactionService,
    private readonly queue: QueueService,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<EventProcessJobPayload>(
      QUEUE_EVENT_PROCESS,
      (job) => this.handle(job),
      {
        connection: this.connection,
        concurrency: Number(process.env.EVENT_PROCESS_CONCURRENCY ?? 16),
      },
    );
    this.worker.on('failed', (job, err) => {
      this.logger.error(`event.process failed jobId=${job?.id} err=${err.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }

  private async handle(job: Job<EventProcessJobPayload>): Promise<void> {
    const data = job.data;
    const occurredAt = new Date(data.receivedAt);

    const fingerprint = this.fingerprinter.compute({
      type: data.type,
      errorType: data.errorType,
      message: data.message,
      stack: data.stack,
      requestContext: data.requestContext,
    });

    const env = await this.projects.resolveEnvironment(data.projectId, data.environmentName);
    const release = await this.projects.resolveRelease(
      data.projectId,
      data.releaseVersion,
      data.releaseCommitSha,
    );

    const title = buildTitle(data);

    const { issue } = await this.issues.upsertOnOccurrence({
      projectId: data.projectId,
      fingerprint,
      type: data.type,
      errorType: data.errorType ?? null,
      title,
      occurredAt,
      releaseVersion: data.releaseVersion ?? null,
    });

    const safeStack = this.redactor.redact(data.stack ?? []) as typeof data.stack;
    const safeRequestContext = this.redactor.redact(data.requestContext ?? {}) as typeof data.requestContext;
    const safePayload = this.redactor.redact(data.redactedPayload ?? {}) as Record<string, unknown>;

    await this.events.insertIdempotent({
      projectId: data.projectId,
      environmentId: env?.id ?? null,
      releaseId: release?.id ?? null,
      fingerprint,
      type: data.type,
      level: data.level ?? 'error',
      errorType: data.errorType ?? null,
      message: data.message,
      stack: safeStack ?? [],
      requestContext: safeRequestContext ?? {},
      redactedPayload: safePayload,
      clientEventId: data.clientEventId ?? null,
      receivedAt: occurredAt,
    });

    await this.queue.enqueueIssueScoreDebounced({
      projectId: data.projectId,
      issueId: issue.id,
      triggerOccurredAt: occurredAt.toISOString(),
    });
  }
}

function buildTitle(data: EventProcessJobPayload): string {
  if (data.type === 'exception') {
    const head = data.errorType ? `${data.errorType}: ` : '';
    return `${head}${truncate(data.message, 240)}`;
  }
  if (data.type === 'failed_request') {
    const status = data.requestContext?.statusCode ?? 'err';
    const route = data.requestContext?.route ?? data.requestContext?.url ?? '/';
    return `${status} ${data.requestContext?.method ?? ''} ${route}`.trim();
  }
  const route = data.requestContext?.route ?? data.requestContext?.url ?? '/';
  return `slow ${data.requestContext?.method ?? ''} ${route}`.trim();
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}
