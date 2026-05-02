import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConnectionOptions, Job, Worker } from 'bullmq';
import { AlertEvaluateJobPayload, QUEUE_ALERT_EVALUATE, QUEUE_CONNECTION_TOKEN } from '@app/queue';
import { AlertsService, AlertRule } from '@app/alerts';
import { IssuesService } from '@app/issues';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Injectable()
export class AlertEvaluateProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AlertEvaluateProcessor.name);
  private worker?: Worker<AlertEvaluateJobPayload>;

  constructor(
    @Inject(QUEUE_CONNECTION_TOKEN) private readonly connection: ConnectionOptions,
    private readonly alerts: AlertsService,
    private readonly issues: IssuesService,
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<AlertEvaluateJobPayload>(
      QUEUE_ALERT_EVALUATE,
      (job) => this.handle(job),
      {
        connection: this.connection,
        concurrency: Number(process.env.ALERT_EVALUATE_CONCURRENCY ?? 4),
      },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.error(`alert.evaluate failed jobId=${job?.id} err=${err.message}`),
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }

  private async handle(job: Job<AlertEvaluateJobPayload>): Promise<void> {
    const { projectId, issueId } = job.data;
    const issue = await this.issues.findById(projectId, issueId).catch(() => null);
    if (!issue) return;

    const rule = await this.rules.findOne({ where: { projectId, enabled: true } });
    const windowMinutes = rule?.conditions.windowMinutes ?? 5;
    const windowStart = new Date(Date.now() - windowMinutes * 60_000);
    const occurrencesInWindow = await this.issues.getOccurrenceCountSince(issueId, windowStart);

    const result = await this.alerts.evaluateAndMaybeCreate({ issue, occurrencesInWindow });
    this.logger.log(`alert.evaluate issueId=${issueId} reason=${result.reason}`);
  }
}
