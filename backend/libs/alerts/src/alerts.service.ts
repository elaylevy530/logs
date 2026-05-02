import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { AlertStatus, SeverityTier } from '@app/common';
import { Issue } from '@app/issues';
import { Alert, AlertSnapshot } from './entities/alert.entity';
import { AlertRule } from './entities/alert-rule.entity';

const TIER_RANK: Record<SeverityTier, number> = { low: 0, medium: 1, high: 2, critical: 3 };

export interface EvaluateInput {
  issue: Issue;
  occurrencesInWindow: number;
}

export interface EvaluateResult {
  created: Alert | null;
  reason: 'created' | 'no_rule' | 'rule_disabled' | 'tier_below' | 'occurrences_below' | 'cooldown' | 'issue_ignored' | 'issue_resolved';
}

@Injectable()
export class AlertsService {
  constructor(
    @InjectRepository(Alert) private readonly alerts: Repository<Alert>,
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
  ) {}

  async evaluateAndMaybeCreate(input: EvaluateInput): Promise<EvaluateResult> {
    const { issue } = input;

    if (issue.status === 'ignored') return { created: null, reason: 'issue_ignored' };
    if (issue.status === 'resolved') return { created: null, reason: 'issue_resolved' };

    const rule = await this.rules.findOne({ where: { projectId: issue.projectId, enabled: true } });
    if (!rule) return { created: null, reason: 'no_rule' };

    const cond = rule.conditions;
    if (TIER_RANK[issue.severityTier] < TIER_RANK[cond.minTier]) {
      return { created: null, reason: 'tier_below' };
    }
    if (input.occurrencesInWindow < cond.minOccurrences) {
      return { created: null, reason: 'occurrences_below' };
    }

    const cooldownStart = new Date(Date.now() - rule.cooldownMinutes * 60_000);
    const recent = await this.alerts.findOne({
      where: { issueId: issue.id, triggeredAt: MoreThanOrEqual(cooldownStart) },
      order: { triggeredAt: 'DESC' },
    });
    if (recent) return { created: null, reason: 'cooldown' };

    const snapshot: AlertSnapshot = {
      issueTitle: issue.title,
      errorType: issue.errorType,
      severityScore: issue.severityScore,
      severityTier: issue.severityTier,
      occurrenceCount: Number(issue.occurrenceCount),
      affectedReleases: issue.affectedReleases ?? [],
      windowMinutes: cond.windowMinutes,
      occurrencesInWindow: input.occurrencesInWindow,
    };

    const alert = this.alerts.create({
      projectId: issue.projectId,
      issueId: issue.id,
      ruleId: rule.id,
      severityTier: issue.severityTier,
      snapshot,
      status: 'new',
      triggeredAt: new Date(),
    });
    const saved = await this.alerts.save(alert);
    return { created: saved, reason: 'created' };
  }

  async list(projectId: string, params: { status?: AlertStatus; limit: number; cursor?: string }): Promise<Alert[]> {
    const qb = this.alerts
      .createQueryBuilder('a')
      .where('a.projectId = :projectId', { projectId })
      .orderBy('a.triggeredAt', 'DESC')
      .limit(params.limit);
    if (params.status) qb.andWhere('a.status = :status', { status: params.status });
    if (params.cursor) qb.andWhere('a.triggeredAt < :cursor', { cursor: params.cursor });
    return qb.getMany();
  }

  async findById(projectId: string, id: string): Promise<Alert> {
    const alert = await this.alerts.findOne({ where: { id, projectId } });
    if (!alert) throw new NotFoundException('alert not found');
    return alert;
  }

  async acknowledge(projectId: string, id: string, ackedBy: string | null): Promise<Alert> {
    const alert = await this.findById(projectId, id);
    if (alert.status === 'new') {
      alert.status = 'acknowledged';
      alert.ackedAt = new Date();
      alert.ackedBy = ackedBy;
      await this.alerts.save(alert);
    }
    return alert;
  }

  async resolve(projectId: string, id: string): Promise<Alert> {
    const alert = await this.findById(projectId, id);
    alert.status = 'resolved';
    alert.resolvedAt = new Date();
    return this.alerts.save(alert);
  }
}
