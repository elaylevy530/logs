import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventType, IssueStatus } from '@app/common';
import { Issue } from './entities/issue.entity';
import { IssueOccurrenceDaily } from './entities/issue-occurrence-daily.entity';

export interface UpsertIssueInput {
  projectId: string;
  fingerprint: string;
  type: EventType;
  errorType: string | null;
  title: string;
  occurredAt: Date;
  releaseVersion?: string | null;
}

export interface UpsertIssueResult {
  issue: Issue;
  isNew: boolean;
}

@Injectable()
export class IssuesService {
  constructor(
    @InjectRepository(Issue) private readonly issues: Repository<Issue>,
    @InjectRepository(IssueOccurrenceDaily) private readonly daily: Repository<IssueOccurrenceDaily>,
  ) {}

  async upsertOnOccurrence(input: UpsertIssueInput): Promise<UpsertIssueResult> {
    const existing = await this.issues.findOne({
      where: { projectId: input.projectId, fingerprint: input.fingerprint },
    });

    if (existing) {
      const releases = new Set(existing.affectedReleases ?? []);
      if (input.releaseVersion) releases.add(input.releaseVersion);
      await this.issues.update(
        { id: existing.id },
        {
          lastSeenAt: input.occurredAt,
          occurrenceCount: () => '"occurrenceCount" + 1',
          affectedReleases: Array.from(releases),
          status: existing.status === 'resolved' ? 'open' : existing.status,
        },
      );
      const refreshed = await this.issues.findOneOrFail({ where: { id: existing.id } });
      await this.bumpDaily(existing.id, input.occurredAt);
      return { issue: refreshed, isNew: false };
    }

    const created = this.issues.create({
      projectId: input.projectId,
      fingerprint: input.fingerprint,
      type: input.type,
      errorType: input.errorType,
      title: input.title,
      status: 'open',
      firstSeenAt: input.occurredAt,
      lastSeenAt: input.occurredAt,
      occurrenceCount: '1',
      affectedReleases: input.releaseVersion ? [input.releaseVersion] : [],
      severityScore: 0,
      severityTier: 'low',
    });
    const saved = await this.issues.save(created);
    await this.bumpDaily(saved.id, input.occurredAt);
    return { issue: saved, isNew: true };
  }

  async findById(projectId: string, issueId: string): Promise<Issue> {
    const issue = await this.issues.findOne({ where: { id: issueId, projectId } });
    if (!issue) throw new NotFoundException('issue not found');
    return issue;
  }

  async setStatus(projectId: string, issueId: string, status: IssueStatus): Promise<Issue> {
    const issue = await this.findById(projectId, issueId);
    issue.status = status;
    issue.resolvedAt = status === 'resolved' ? new Date() : null;
    return this.issues.save(issue);
  }

  async getOccurrenceCountSince(issueId: string, since: Date): Promise<number> {
    const sinceDay = toDayString(since);
    const rows = await this.daily
      .createQueryBuilder('d')
      .select('COALESCE(SUM(d.count), 0)', 'sum')
      .where('d.issueId = :issueId', { issueId })
      .andWhere('d.day >= :sinceDay', { sinceDay })
      .getRawOne<{ sum: string }>();
    return Number(rows?.sum ?? 0);
  }

  private async bumpDaily(issueId: string, occurredAt: Date): Promise<void> {
    const day = toDayString(occurredAt);
    await this.daily.query(
      `INSERT INTO issue_occurrence_daily ("issueId", day, count)
       VALUES ($1, $2, 1)
       ON CONFLICT ("issueId", day)
       DO UPDATE SET count = issue_occurrence_daily.count + 1`,
      [issueId, day],
    );
  }
}

function toDayString(d: Date): string {
  return d.toISOString().slice(0, 10);
}
