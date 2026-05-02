import { randomUUID } from 'crypto';
import { BugIntelEvent, BugIntelOptions, RedactionConfig } from './types';
import { DEFAULT_REDACTION_CONFIG, redact } from './redactor';

interface NormalizedOptions {
  endpoint: string;
  apiKey: string;
  environment: string;
  release?: string;
  commitSha?: string;
  enabled: boolean;
  batchMaxEvents: number;
  batchMaxBytes: number;
  flushIntervalMs: number;
  maxQueueSize: number;
  ignoreRoutes: (string | RegExp)[];
  ignoreStatusCodes: number[];
  capture4xx: boolean;
  slowRequestThresholdMs: number;
  redaction: RedactionConfig;
  onError: (err: Error) => void;
}

export class BugIntelClient {
  private readonly opts: NormalizedOptions;
  private queue: BugIntelEvent[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private inFlight = false;
  private circuitOpenUntil = 0;

  constructor(options: BugIntelOptions) {
    this.opts = normalize(options);
    if (this.opts.enabled) this.startTimer();
  }

  enabled(): boolean {
    return this.opts.enabled;
  }

  config(): NormalizedOptions {
    return this.opts;
  }

  capture(event: BugIntelEvent): void {
    try {
      if (!this.opts.enabled) return;

      const enriched: BugIntelEvent = {
        ...event,
        clientEventId: event.clientEventId ?? randomUUID(),
        environment: event.environment ?? this.opts.environment,
        release: event.release ?? this.opts.release,
        commitSha: event.commitSha ?? this.opts.commitSha,
        occurredAt: event.occurredAt ?? new Date().toISOString(),
        payload: event.payload ? (redact(event.payload, this.opts.redaction) as Record<string, unknown>) : undefined,
        stack: event.stack ? (redact(event.stack, this.opts.redaction) as typeof event.stack) : undefined,
        requestContext: event.requestContext
          ? (redact(event.requestContext, this.opts.redaction) as typeof event.requestContext)
          : undefined,
      };

      if (this.queue.length >= this.opts.maxQueueSize) {
        this.queue.shift();
      }
      this.queue.push(enriched);

      if (this.queue.length >= this.opts.batchMaxEvents) {
        void this.flush();
      }
    } catch (err) {
      this.opts.onError(err as Error);
    }
  }

  shouldIgnoreRoute(route: string | undefined): boolean {
    if (!route) return false;
    return this.opts.ignoreRoutes.some((r) => (typeof r === 'string' ? r === route : r.test(route)));
  }

  shouldCaptureStatus(status: number | undefined): boolean {
    if (status === undefined) return true;
    if (this.opts.ignoreStatusCodes.includes(status)) return false;
    if (status >= 500) return true;
    if (status >= 400 && this.opts.capture4xx) return true;
    return false;
  }

  isSlow(latencyMs: number | undefined): boolean {
    if (latencyMs === undefined) return false;
    return latencyMs >= this.opts.slowRequestThresholdMs;
  }

  async flush(): Promise<void> {
    if (this.inFlight || this.queue.length === 0) return;
    if (Date.now() < this.circuitOpenUntil) return;

    this.inFlight = true;
    const batch = this.queue.splice(0, this.opts.batchMaxEvents);

    try {
      const res = await fetchWithTimeout(`${this.opts.endpoint.replace(/\/$/, '')}/v1/events/batch`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': this.opts.apiKey,
          'user-agent': 'bug-intel-sdk-nestjs/0.1',
        },
        body: JSON.stringify({ sdkName: 'sdk-nestjs', sdkVersion: '0.1.0', events: batch }),
      });

      if (!res.ok) {
        if (res.status >= 500 || res.status === 429) {
          this.queue.unshift(...batch);
          this.openCircuitFor(15_000);
        }
        // 4xx other than 429 are dropped; client error means our payload is bad.
      }
    } catch (err) {
      this.queue.unshift(...batch);
      this.openCircuitFor(15_000);
      this.opts.onError(err as Error);
    } finally {
      this.inFlight = false;
    }
  }

  private openCircuitFor(ms: number): void {
    this.circuitOpenUntil = Date.now() + ms;
  }

  private startTimer(): void {
    if (this.flushTimer) return;
    this.flushTimer = setInterval(() => {
      void this.flush();
    }, this.opts.flushIntervalMs);
    this.flushTimer.unref?.();
  }

  async shutdown(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    await this.flush();
  }
}

function normalize(o: BugIntelOptions): NormalizedOptions {
  return {
    endpoint: o.endpoint,
    apiKey: o.apiKey,
    environment: o.environment ?? process.env.NODE_ENV ?? 'production',
    release: o.release,
    commitSha: o.commitSha,
    enabled: o.enabled ?? true,
    batchMaxEvents: o.batchMaxEvents ?? 50,
    batchMaxBytes: o.batchMaxBytes ?? 65_536,
    flushIntervalMs: o.flushIntervalMs ?? 5000,
    maxQueueSize: o.maxQueueSize ?? 1000,
    ignoreRoutes: o.ignoreRoutes ?? [/^\/healthz$/, /^\/readyz$/, /^\/metrics$/],
    ignoreStatusCodes: o.ignoreStatusCodes ?? [],
    capture4xx: o.capture4xx ?? false,
    slowRequestThresholdMs: o.slowRequestThresholdMs ?? 2000,
    redaction: { ...DEFAULT_REDACTION_CONFIG, ...(o.redaction ?? {}) },
    onError: o.onError ?? (() => undefined),
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ac.signal });
  } finally {
    clearTimeout(t);
  }
}
