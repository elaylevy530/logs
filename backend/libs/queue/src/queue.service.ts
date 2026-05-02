import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_ALERT_EVALUATE, QUEUE_EVENT_PROCESS, QUEUE_ISSUE_SCORE } from './queue-names';
import { AlertEvaluateJobPayload, EventProcessJobPayload, IssueScoreJobPayload } from './job-payloads';
import { QUEUE_CONNECTION_TOKEN } from './tokens';
import { ConnectionOptions } from 'bullmq';

const SCORE_DEBOUNCE_MS = Number(process.env.ISSUE_SCORE_DEBOUNCE_MS ?? 30_000);

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private eventProcess!: Queue<EventProcessJobPayload>;
  private issueScore!: Queue<IssueScoreJobPayload>;
  private alertEvaluate!: Queue<AlertEvaluateJobPayload>;

  constructor(@Inject(QUEUE_CONNECTION_TOKEN) private readonly connection: ConnectionOptions) {}

  onModuleInit(): void {
    const opts = { connection: this.connection };
    this.eventProcess = new Queue<EventProcessJobPayload>(QUEUE_EVENT_PROCESS, opts);
    this.issueScore = new Queue<IssueScoreJobPayload>(QUEUE_ISSUE_SCORE, opts);
    this.alertEvaluate = new Queue<AlertEvaluateJobPayload>(QUEUE_ALERT_EVALUATE, opts);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.eventProcess?.close(), this.issueScore?.close(), this.alertEvaluate?.close()]);
  }

  async enqueueEventProcess(payload: EventProcessJobPayload): Promise<void> {
    await this.eventProcess.add('process', payload, {
      removeOnComplete: { age: 3600, count: 5000 },
      removeOnFail: { age: 86400, count: 5000 },
      attempts: 5,
      backoff: { type: 'exponential', delay: 500 },
    });
  }

  async enqueueIssueScoreDebounced(payload: IssueScoreJobPayload): Promise<void> {
    // Use issueId as the jobId to coalesce duplicates within the debounce window.
    await this.issueScore.add('score', payload, {
      jobId: `score:${payload.issueId}`,
      delay: SCORE_DEBOUNCE_MS,
      removeOnComplete: { age: 3600, count: 1000 },
      removeOnFail: { age: 86400, count: 1000 },
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
    });
  }

  async enqueueAlertEvaluate(payload: AlertEvaluateJobPayload): Promise<void> {
    await this.alertEvaluate.add('evaluate', payload, {
      jobId: `evaluate:${payload.issueId}:${payload.triggerOccurredAt}`,
      removeOnComplete: { age: 3600, count: 1000 },
      removeOnFail: { age: 86400, count: 1000 },
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
    });
  }
}
