import { Injectable } from '@nestjs/common';
import { EventType, SeverityTier } from '@app/common';

export interface SeverityInput {
  type: EventType;
  totalOccurrences: number;
  occurrencesLast5m: number;
  occurrencesLast1h: number;
  occurrencesLast24h: number;
  affectedReleaseCount: number;
  isRegression: boolean;
}

export interface SeverityResult {
  score: number;
  tier: SeverityTier;
  reasons: string[];
}

@Injectable()
export class SeverityService {
  compute(input: SeverityInput): SeverityResult {
    let score = 0;
    const reasons: string[] = [];

    const typeWeight = TYPE_WEIGHT[input.type] ?? 5;
    score += typeWeight;
    reasons.push(`type:${input.type}+${typeWeight}`);

    const velocity = bandedVelocity(input.occurrencesLast5m, input.occurrencesLast1h, input.occurrencesLast24h);
    score += velocity.score;
    if (velocity.score > 0) reasons.push(velocity.reason);

    const volume = bandedVolume(input.totalOccurrences);
    score += volume.score;
    if (volume.score > 0) reasons.push(volume.reason);

    if (input.affectedReleaseCount >= 2) {
      score += 10;
      reasons.push('multi-release+10');
    }

    if (input.isRegression) {
      score += 15;
      reasons.push('regression+15');
    }

    score = clamp(score, 0, 100);
    const tier = scoreToTier(score);
    return { score, tier, reasons };
  }
}

const TYPE_WEIGHT: Record<EventType, number> = {
  exception: 25,
  failed_request: 15,
  slow_request: 5,
};

function bandedVelocity(last5m: number, last1h: number, last24h: number) {
  if (last5m >= 50) return { score: 35, reason: 'velocity:>=50/5m+35' };
  if (last5m >= 10) return { score: 25, reason: 'velocity:>=10/5m+25' };
  if (last1h >= 100) return { score: 20, reason: 'velocity:>=100/1h+20' };
  if (last1h >= 20) return { score: 12, reason: 'velocity:>=20/1h+12' };
  if (last24h >= 200) return { score: 8, reason: 'velocity:>=200/24h+8' };
  return { score: 0, reason: '' };
}

function bandedVolume(total: number) {
  if (total >= 1000) return { score: 20, reason: 'volume:>=1000+20' };
  if (total >= 100) return { score: 12, reason: 'volume:>=100+12' };
  if (total >= 10) return { score: 6, reason: 'volume:>=10+6' };
  return { score: 0, reason: '' };
}

function scoreToTier(score: number): SeverityTier {
  if (score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}
