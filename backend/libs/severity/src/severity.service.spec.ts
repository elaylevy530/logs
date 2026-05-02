import { SeverityInput, SeverityService } from './severity.service';

describe('SeverityService', () => {
  let service: SeverityService;

  beforeEach(() => {
    service = new SeverityService();
  });

  const baseline = (over: Partial<SeverityInput> = {}): SeverityInput => ({
    type: 'exception',
    totalOccurrences: 1,
    occurrencesLast5m: 0,
    occurrencesLast1h: 0,
    occurrencesLast24h: 0,
    affectedReleaseCount: 1,
    isRegression: false,
    ...over,
  });

  it('rates a single fresh exception as low', () => {
    const r = service.compute(baseline());
    expect(r.tier).toBe('low');
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(35);
  });

  it('escalates to critical on a burst of >=50/5m plus high volume (>=1000 total)', () => {
    const r = service.compute(
      baseline({
        totalOccurrences: 1200,
        occurrencesLast5m: 60,
        occurrencesLast1h: 1200,
        occurrencesLast24h: 1200,
      }),
    );
    expect(r.tier).toBe('critical');
    expect(r.score).toBeGreaterThanOrEqual(80);
    expect(r.reasons).toEqual(expect.arrayContaining([expect.stringMatching(/velocity:>=50\/5m/)]));
  });

  it('escalates to high on >=10 occurrences in 5 minutes plus volume', () => {
    const r = service.compute(
      baseline({ totalOccurrences: 100, occurrencesLast5m: 12, occurrencesLast1h: 50, occurrencesLast24h: 100 }),
    );
    expect(['high', 'critical']).toContain(r.tier);
  });

  it('rates slow_request as low even with high occurrences', () => {
    const r = service.compute(
      baseline({ type: 'slow_request', totalOccurrences: 50, occurrencesLast1h: 50 }),
    );
    expect(['low', 'medium']).toContain(r.tier);
  });

  it('adds the regression bonus when isRegression is true', () => {
    const without = service.compute(baseline({ totalOccurrences: 30, occurrencesLast1h: 25 }));
    const withReg = service.compute(
      baseline({ totalOccurrences: 30, occurrencesLast1h: 25, isRegression: true }),
    );

    expect(withReg.score).toBe(without.score + 15);
    expect(withReg.reasons).toEqual(expect.arrayContaining(['regression+15']));
  });

  it('adds the multi-release bonus when affecting >=2 releases', () => {
    const oneRelease = service.compute(baseline({ totalOccurrences: 50, affectedReleaseCount: 1 }));
    const twoReleases = service.compute(baseline({ totalOccurrences: 50, affectedReleaseCount: 2 }));

    expect(twoReleases.score).toBe(oneRelease.score + 10);
    expect(twoReleases.reasons).toEqual(expect.arrayContaining(['multi-release+10']));
  });

  it('clamps score at 100 even when every signal fires', () => {
    const r = service.compute({
      type: 'exception',
      totalOccurrences: 5000,
      occurrencesLast5m: 200,
      occurrencesLast1h: 500,
      occurrencesLast24h: 5000,
      affectedReleaseCount: 5,
      isRegression: true,
    });
    expect(r.score).toBe(100);
    expect(r.tier).toBe('critical');
  });

  it('records reason strings for every signal that fires', () => {
    const r = service.compute(
      baseline({
        type: 'exception',
        totalOccurrences: 100,
        occurrencesLast5m: 60,
        affectedReleaseCount: 3,
        isRegression: true,
      }),
    );
    expect(r.reasons).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^type:exception/),
        expect.stringMatching(/^velocity:/),
        expect.stringMatching(/^volume:/),
        'multi-release+10',
        'regression+15',
      ]),
    );
  });

  it('weighs failed_request lower than exception for the same volume', () => {
    const exc = service.compute(baseline({ type: 'exception', totalOccurrences: 50 }));
    const fail = service.compute(baseline({ type: 'failed_request', totalOccurrences: 50 }));
    expect(exc.score).toBeGreaterThan(fail.score);
  });

  it('returns score in [0, 100]', () => {
    const r = service.compute(baseline());
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});
