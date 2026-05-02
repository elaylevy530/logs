import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConnectionOptions, Job, Worker } from 'bullmq';
import { Repository } from 'typeorm';
import { Issue } from '@app/issues';
import { EventsRepository } from '@app/events';
import { SeverityService, SeverityInput } from '@app/severity';
import {
  IssueScoreJobPayload,
  QUEUE_CONNECTION_TOKEN,
  QUEUE_ISSUE_SCORE,
  QueueService,
} from '@app/queue';
import { SeverityTier } from '@app/common';

const TIER_RANK: Record<SeverityTier, number> = { low: 0, medium: 1, high: 2, critical: 3 };
const ALERT_DEFAULT_MIN_TIER = (process.env.ALERT_DEFAULT_MIN_TIER ?? 'high') as SeverityTier;

@Injectable()
export class IssueScoreProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IssueScoreProcessor.name);
  private worker?: Worker<IssueScoreJobPayload>;

  constructor(
    @Inject(QUEUE_CONNECTION_TOKEN) private readonly connection: ConnectionOptions,
    @InjectRepository(Issue) private readonly issues: Repository<Issue>,
    private readonly events: EventsRepository,
    private readonly severity: SeverityService,
    private readonly queue: QueueService,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<IssueScoreJobPayload>(
      QUEUE_ISSUE_SCORE,
      (job) => this.handle(job),
      {
        connection: this.connection,
        concurrency: Number(process.env.ISSUE_SCORE_CONCURRENCY ?? 4),
      },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.error(`issue.score failed jobId=${job?.id} err=${err.message}`),
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }

  private async handle(job: Job<IssueScoreJobPayload>): Promise<void> {
    const { issueId, projectId, triggerOccurredAt } = job.data;
    const issue = await this.issues.findOne({ where: { id: issueId } });
    if (!issue) return;

    const now = new Date();
    const since5m = new Date(now.getTime() - 5 * 60_000);
    const since1h = new Date(now.getTime() - 60 * 60_000);
    const since24h = new Date(now.getTime() - 24 * 60 * 60_000);

    const [last5m, last1h, last24h] = await Promise.all([
      this.events.countSince(projectId, issue.fingerprint, since5m),
      this.events.countSince(projectId, issue.fingerprint, since1h),
      this.events.countSince(projectId, issue.fingerprint, since24h),
    ]);

    const previousTier = issue.severityTier;

    const input: SeverityInput = {
      type: issue.type,
      totalOccurrences: Number(issue.occurrenceCount),
      occurrencesLast5m: last5m,
      occurrencesLast1h: last1h,
      occurrencesLast24h: last24h,
      affectedReleaseCount: issue.affectedReleases?.length ?? 0,
      isRegression: issue.status === 'open' && !!issue.resolvedAt,
    };

    const result = this.severity.compute(input);

    await this.issues.update(
      { id: issueId },
      {
        severityScore: result.score,
        severityTier: result.tier,
        lastScoredAt: now,
      },
    );

    const crossedThreshold =
      TIER_RANK[result.tier] >= TIER_RANK[ALERT_DEFAULT_MIN_TIER] &&
      TIER_RANK[result.tier] >= TIER_RANK[previousTier];

    if (crossedThreshold) {
      await this.queue.enqueueAlertEvaluate({
        projectId,
        issueId,
        triggerOccurredAt,
      });
    }
  }
}
