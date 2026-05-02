import { BugIntelClient } from './client';
import { BugIntelEvent } from './types';

type FetchMock = jest.Mock<Promise<Response>, [string, RequestInit?]>;

const buildEvent = (over: Partial<BugIntelEvent> = {}): BugIntelEvent => ({
  type: 'exception',
  message: 'boom',
  ...over,
});

const buildResponse = (status: number, body: Record<string, unknown> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('BugIntelClient', () => {
  let fetchMock: FetchMock;
  const realFetch = global.fetch;

  beforeEach(() => {
    fetchMock = jest.fn().mockResolvedValue(buildResponse(202, { accepted: 1 }));
    (global as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    (global as { fetch: typeof fetch }).fetch = realFetch;
  });

  const buildClient = (over: Partial<ConstructorParameters<typeof BugIntelClient>[0]> = {}) =>
    new BugIntelClient({
      endpoint: 'https://api.test',
      apiKey: 'k',
      flushIntervalMs: 60_000,
      ...over,
    });

  describe('capture + flush', () => {
    it('flushes when batch reaches batchMaxEvents', async () => {
      const client = buildClient({ batchMaxEvents: 2 });
      client.capture(buildEvent());
      client.capture(buildEvent());

      await Promise.resolve();
      await Promise.resolve();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe('https://api.test/v1/events/batch');
      const body = JSON.parse(String(init!.body));
      expect(body.events).toHaveLength(2);
      expect(body.sdkName).toBe('sdk-nestjs');
      await client.shutdown();
    });

    it('sends the api key header', async () => {
      const client = buildClient({ apiKey: 'my-secret-key', batchMaxEvents: 1 });
      client.capture(buildEvent());
      await Promise.resolve();
      await Promise.resolve();

      const init = fetchMock.mock.calls[0]![1]!;
      const headers = init.headers as Record<string, string>;
      expect(headers['x-api-key']).toBe('my-secret-key');
      await client.shutdown();
    });

    it('enriches events with clientEventId, occurredAt and environment defaults', async () => {
      const client = buildClient({ environment: 'prod', batchMaxEvents: 1 });
      client.capture(buildEvent({ message: 'm' }));
      await Promise.resolve();
      await Promise.resolve();

      const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body));
      const event = body.events[0];
      expect(event.clientEventId).toMatch(/[0-9a-f-]{36}/);
      expect(event.occurredAt).toMatch(/T/);
      expect(event.environment).toBe('prod');
      await client.shutdown();
    });

    it('redacts payload before sending', async () => {
      const client = buildClient({ batchMaxEvents: 1 });
      client.capture(buildEvent({ payload: { password: 'p', name: 'ok' } }));
      await Promise.resolve();
      await Promise.resolve();

      const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body));
      expect(body.events[0].payload.password).toBe('[REDACTED]');
      expect(body.events[0].payload.name).toBe('ok');
      await client.shutdown();
    });
  });

  describe('queue limits', () => {
    it('drops the oldest event when maxQueueSize is exceeded', async () => {
      const client = buildClient({ maxQueueSize: 2, batchMaxEvents: 100 });
      client.capture(buildEvent({ message: 'a' }));
      client.capture(buildEvent({ message: 'b' }));
      client.capture(buildEvent({ message: 'c' }));

      await client.flush();

      const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body));
      expect(body.events.map((e: { message: string }) => e.message)).toEqual(['b', 'c']);
      await client.shutdown();
    });
  });

  describe('circuit breaker', () => {
    it('reopens the circuit on 5xx and re-queues the batch', async () => {
      fetchMock.mockResolvedValueOnce(buildResponse(503));
      const client = buildClient({ batchMaxEvents: 100 });
      client.capture(buildEvent({ message: 'a' }));

      await client.flush();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await client.flush();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await client.shutdown();
    });

    it('reopens the circuit on 429 and re-queues the batch', async () => {
      fetchMock.mockResolvedValueOnce(buildResponse(429));
      const client = buildClient({ batchMaxEvents: 100 });
      client.capture(buildEvent());

      await client.flush();
      await client.flush();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await client.shutdown();
    });

    it('drops batch on 4xx other than 429 (bad payload)', async () => {
      fetchMock.mockResolvedValueOnce(buildResponse(400));
      const client = buildClient({ batchMaxEvents: 100 });
      client.capture(buildEvent());

      await client.flush();
      await client.flush();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await client.shutdown();
    });

    it('reopens the circuit on a network error and surfaces it via onError', async () => {
      const onError = jest.fn();
      fetchMock.mockRejectedValueOnce(new Error('network'));
      const client = buildClient({ batchMaxEvents: 100, onError });
      client.capture(buildEvent());

      await client.flush();
      expect(onError).toHaveBeenCalledTimes(1);
      expect((onError.mock.calls[0]![0] as Error).message).toBe('network');
      await client.shutdown();
    });
  });

  describe('selectivity helpers', () => {
    it('shouldIgnoreRoute matches strings and regex', () => {
      const client = buildClient({ ignoreRoutes: ['/healthz', /^\/internal/] });
      expect(client.shouldIgnoreRoute('/healthz')).toBe(true);
      expect(client.shouldIgnoreRoute('/internal/secret')).toBe(true);
      expect(client.shouldIgnoreRoute('/api/orders')).toBe(false);
      expect(client.shouldIgnoreRoute(undefined)).toBe(false);
    });

    it('shouldCaptureStatus respects capture4xx and ignoreStatusCodes', () => {
      const client = buildClient({ capture4xx: true, ignoreStatusCodes: [404] });
      expect(client.shouldCaptureStatus(500)).toBe(true);
      expect(client.shouldCaptureStatus(401)).toBe(true);
      expect(client.shouldCaptureStatus(404)).toBe(false);
      expect(client.shouldCaptureStatus(200)).toBe(false);
    });

    it('isSlow respects slowRequestThresholdMs', () => {
      const client = buildClient({ slowRequestThresholdMs: 500 });
      expect(client.isSlow(499)).toBe(false);
      expect(client.isSlow(500)).toBe(true);
      expect(client.isSlow(undefined)).toBe(false);
    });
  });

  describe('shutdown', () => {
    it('flushes any remaining events and stops the timer', async () => {
      const client = buildClient({ batchMaxEvents: 100 });
      client.capture(buildEvent({ message: 'final' }));

      await client.shutdown();

      const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body));
      expect(body.events).toHaveLength(1);
    });
  });

  describe('disabled', () => {
    it('drops captures when enabled=false', async () => {
      const client = buildClient({ enabled: false, batchMaxEvents: 1 });
      client.capture(buildEvent());
      await Promise.resolve();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
