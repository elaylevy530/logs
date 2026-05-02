import { Repository } from 'typeorm';
import { Issue } from '@app/issues';
import { AlertsService } from './alerts.service';
import { Alert } from './entities/alert.entity';
import { AlertRule, AlertRuleConditions } from './entities/alert-rule.entity';

const PROJECT_ID = '11111111-1111-1111-1111-111111111111';

const buildIssue = (over: Partial<Issue> = {}): Issue =>
  ({
    id: '22222222-2222-2222-2222-222222222222',
    projectId: PROJECT_ID,
    fingerprint: 'fp',
    type: 'exception',
    errorType: 'TypeError',
    title: 'TypeError: x',
    status: 'open',
    firstSeenAt: new Date('2026-01-01T00:00:00Z'),
    lastSeenAt: new Date('2026-01-01T00:01:00Z'),
    occurrenceCount: '42',
    affectedReleases: ['1.0.0'],
    severityScore: 80,
    severityTier: 'critical',
    lastScoredAt: new Date('2026-01-01T00:01:00Z'),
    resolvedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:01:00Z'),
    ...over,
  }) as Issue;

const buildRule = (over: Partial<AlertRule> = {}): AlertRule =>
  ({
    id: '33333333-3333-3333-3333-333333333333',
    projectId: PROJECT_ID,
    name: 'default',
    conditions: { minTier: 'high', minOccurrences: 5, windowMinutes: 5 } satisfies AlertRuleConditions,
    cooldownMinutes: 30,
    enabled: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  }) as AlertRule;

describe('AlertsService.evaluateAndMaybeCreate', () => {
  let alertsRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let rulesRepo: { findOne: jest.Mock };
  let service: AlertsService;

  beforeEach(() => {
    alertsRepo = {
      findOne: jest.fn(),
      create: jest.fn((entity: unknown) => entity as Alert),
      save: jest.fn(async (alert: unknown) => ({ ...(alert as Alert), id: 'alert-id' }) as Alert),
    };
    rulesRepo = { findOne: jest.fn() };
    service = new AlertsService(
      alertsRepo as unknown as Repository<Alert>,
      rulesRepo as unknown as Repository<AlertRule>,
    );
  });

  it('skips ignored issues', async () => {
    const result = await service.evaluateAndMaybeCreate({
      issue: buildIssue({ status: 'ignored' }),
      occurrencesInWindow: 100,
    });

    expect(result).toEqual({ created: null, reason: 'issue_ignored' });
    expect(rulesRepo.findOne).not.toHaveBeenCalled();
  });

  it('skips resolved issues', async () => {
    const result = await service.evaluateAndMaybeCreate({
      issue: buildIssue({ status: 'resolved' }),
      occurrencesInWindow: 100,
    });

    expect(result).toEqual({ created: null, reason: 'issue_resolved' });
    expect(rulesRepo.findOne).not.toHaveBeenCalled();
  });

  it('returns no_rule when there is no enabled rule for the project', async () => {
    rulesRepo.findOne.mockResolvedValue(null);

    const result = await service.evaluateAndMaybeCreate({
      issue: buildIssue(),
      occurrencesInWindow: 100,
    });

    expect(result.reason).toBe('no_rule');
    expect(result.created).toBeNull();
  });

  it('returns tier_below when issue severity is under the rule minTier', async () => {
    rulesRepo.findOne.mockResolvedValue(buildRule({ conditions: { minTier: 'critical', minOccurrences: 1, windowMinutes: 5 } }));

    const result = await service.evaluateAndMaybeCreate({
      issue: buildIssue({ severityTier: 'high' }),
      occurrencesInWindow: 100,
    });

    expect(result.reason).toBe('tier_below');
    expect(alertsRepo.save).not.toHaveBeenCalled();
  });

  it('returns occurrences_below when occurrencesInWindow is under the rule threshold', async () => {
    rulesRepo.findOne.mockResolvedValue(buildRule());

    const result = await service.evaluateAndMaybeCreate({
      issue: buildIssue(),
      occurrencesInWindow: 2,
    });

    expect(result.reason).toBe('occurrences_below');
    expect(alertsRepo.save).not.toHaveBeenCalled();
  });

  it('returns cooldown when a recent alert exists for the same issue', async () => {
    rulesRepo.findOne.mockResolvedValue(buildRule({ cooldownMinutes: 30 }));
    alertsRepo.findOne.mockResolvedValue({ id: 'existing-alert', triggeredAt: new Date() } as Alert);

    const result = await service.evaluateAndMaybeCreate({
      issue: buildIssue(),
      occurrencesInWindow: 100,
    });

    expect(result.reason).toBe('cooldown');
    expect(alertsRepo.save).not.toHaveBeenCalled();
  });

  it('creates an alert with a snapshot when all conditions are met', async () => {
    rulesRepo.findOne.mockResolvedValue(buildRule());
    alertsRepo.findOne.mockResolvedValue(null);

    const issue = buildIssue();
    const result = await service.evaluateAndMaybeCreate({ issue, occurrencesInWindow: 17 });

    expect(result.reason).toBe('created');
    expect(result.created).not.toBeNull();
    expect(alertsRepo.save).toHaveBeenCalledTimes(1);

    const savedArg = alertsRepo.create.mock.calls[0]![0]! as Alert;
    expect(savedArg.projectId).toBe(PROJECT_ID);
    expect(savedArg.issueId).toBe(issue.id);
    expect(savedArg.severityTier).toBe('critical');
    expect(savedArg.status).toBe('new');
    expect(savedArg.snapshot).toMatchObject({
      issueTitle: issue.title,
      errorType: issue.errorType,
      severityScore: issue.severityScore,
      severityTier: issue.severityTier,
      occurrenceCount: 42,
      affectedReleases: ['1.0.0'],
      windowMinutes: 5,
      occurrencesInWindow: 17,
    });
  });
});
