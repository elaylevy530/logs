import { StackFrame } from '@app/common';
import { FingerprintService } from './fingerprint.service';

describe('FingerprintService', () => {
  let service: FingerprintService;

  beforeEach(() => {
    service = new FingerprintService();
  });

  const stackFrame = (over: Partial<StackFrame> = {}): StackFrame => ({
    function: 'doWork',
    file: '/app/src/payments/charge.ts',
    lineno: 42,
    inApp: true,
    ...over,
  });

  describe('exception fingerprints', () => {
    it('returns identical fingerprints for the same errorType + stack', () => {
      const stack = [stackFrame(), stackFrame({ function: 'inner', lineno: 7 })];

      const a = service.compute({ type: 'exception', errorType: 'TypeError', message: 'a', stack });
      const b = service.compute({ type: 'exception', errorType: 'TypeError', message: 'b', stack });

      expect(a).toBe(b);
    });

    it('returns different fingerprints when a top frame differs', () => {
      const stackA = [stackFrame(), stackFrame({ function: 'inner', lineno: 7 })];
      const stackB = [stackFrame(), stackFrame({ function: 'inner', lineno: 99 })];

      const a = service.compute({ type: 'exception', errorType: 'TypeError', message: 'm', stack: stackA });
      const b = service.compute({ type: 'exception', errorType: 'TypeError', message: 'm', stack: stackB });

      expect(a).not.toBe(b);
    });

    it('returns different fingerprints for different errorTypes with the same stack', () => {
      const stack = [stackFrame()];

      const a = service.compute({ type: 'exception', errorType: 'TypeError', message: 'm', stack });
      const b = service.compute({ type: 'exception', errorType: 'RangeError', message: 'm', stack });

      expect(a).not.toBe(b);
    });

    it('falls back to a normalized message when there is no stack', () => {
      const a = service.compute({ type: 'exception', errorType: 'Err', message: 'failed at id 12345' });
      const b = service.compute({ type: 'exception', errorType: 'Err', message: 'failed at id 99999' });
      const c = service.compute({ type: 'exception', errorType: 'Err', message: 'totally different' });

      expect(a).toBe(b);
      expect(a).not.toBe(c);
    });

    it('treats missing errorType as UnknownError consistently', () => {
      const stack = [stackFrame()];
      const a = service.compute({ type: 'exception', message: 'x', stack });
      const b = service.compute({ type: 'exception', errorType: null, message: 'x', stack });

      expect(a).toBe(b);
    });

    it('prefers in-app frames over node_modules frames when computing fingerprint', () => {
      const externalFrame: StackFrame = {
        function: 'wrap',
        file: '/app/node_modules/express/lib/router.js',
        lineno: 100,
        inApp: false,
      };
      const inAppFrame = stackFrame({ function: 'handleCharge', lineno: 11 });

      const a = service.compute({
        type: 'exception',
        errorType: 'E',
        message: 'm',
        stack: [externalFrame, inAppFrame],
      });
      const b = service.compute({
        type: 'exception',
        errorType: 'E',
        message: 'm',
        stack: [inAppFrame],
      });

      expect(a).toBe(b);
    });
  });

  describe('failed_request fingerprints', () => {
    it('groups together routes that differ only by numeric id segment', () => {
      const a = service.compute({
        type: 'failed_request',
        message: 'fail',
        requestContext: { method: 'GET', route: '/users/123/orders', statusCode: 500 },
      });
      const b = service.compute({
        type: 'failed_request',
        message: 'fail',
        requestContext: { method: 'GET', route: '/users/9876/orders', statusCode: 500 },
      });

      expect(a).toBe(b);
    });

    it('groups together routes that differ only by uuid segment', () => {
      const a = service.compute({
        type: 'failed_request',
        message: 'fail',
        requestContext: {
          method: 'POST',
          route: '/orgs/3a7c2cba-2c4d-4d5d-9c11-7d3b1a2c2d3e/projects',
          statusCode: 502,
        },
      });
      const b = service.compute({
        type: 'failed_request',
        message: 'fail',
        requestContext: {
          method: 'POST',
          route: '/orgs/cccccccc-2c4d-4d5d-9c11-7d3b1a2cdead/projects',
          statusCode: 502,
        },
      });

      expect(a).toBe(b);
    });

    it('separates failed_request fingerprints by status code', () => {
      const ctx = { method: 'GET', route: '/healthz' } as const;
      const a = service.compute({
        type: 'failed_request',
        message: 'm',
        requestContext: { ...ctx, statusCode: 500 },
      });
      const b = service.compute({
        type: 'failed_request',
        message: 'm',
        requestContext: { ...ctx, statusCode: 503 },
      });

      expect(a).not.toBe(b);
    });
  });

  describe('slow_request fingerprints', () => {
    it('does not include status code', () => {
      const a = service.compute({
        type: 'slow_request',
        message: 'slow',
        requestContext: { method: 'GET', route: '/api/x', statusCode: 200, latencyMs: 3000 },
      });
      const b = service.compute({
        type: 'slow_request',
        message: 'slow',
        requestContext: { method: 'GET', route: '/api/x', statusCode: 201, latencyMs: 3000 },
      });

      expect(a).toBe(b);
    });
  });

  describe('contract', () => {
    it('produces a 32-char hex hash', () => {
      const fp = service.compute({ type: 'exception', errorType: 'E', message: 'm' });
      expect(fp).toMatch(/^[0-9a-f]{32}$/);
    });
  });
});
