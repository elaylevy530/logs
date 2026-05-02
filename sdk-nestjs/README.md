# @bug-intel/sdk-nestjs

Bug Intelligence SDK for NestJS. Captures runtime exceptions, failed requests, and abnormal latency from your production app, batches them in memory, and ships them to the Bug Intelligence backend.

> Designed to be **fail-open**: SDK failures must never crash the host app.

## Install

```bash
npm install @bug-intel/sdk-nestjs
```

Peer dependencies: `@nestjs/common` (^10 || ^11), `@nestjs/core` (^10 || ^11), `rxjs` (^7). Node 18+.

## Quick start

```ts
import { Module } from '@nestjs/common';
import { BugIntelModule } from '@bug-intel/sdk-nestjs';

@Module({
  imports: [
    BugIntelModule.forRoot({
      endpoint: process.env.BUG_INTEL_ENDPOINT!,   // e.g. https://api.bug-intel.example.com
      apiKey: process.env.BUG_INTEL_INGEST_KEY!,
      environment: process.env.NODE_ENV,
      release: process.env.APP_VERSION,
      commitSha: process.env.GIT_COMMIT,
    }),
  ],
})
export class AppModule {}
```

That's it. The module:

- Registers a global `ExceptionFilter` (extends `BaseExceptionFilter` so user-visible behavior is unchanged).
- Registers a global `Interceptor` for request context, failed-request, and slow-request capture.
- Installs `process.on('uncaughtException' | 'unhandledRejection')` hooks for non-HTTP errors.
- Flushes on `SIGTERM`, `SIGINT`, `beforeExit`.

## Async configuration

```ts
BugIntelModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    endpoint: config.get('BUG_INTEL_ENDPOINT')!,
    apiKey: config.get('BUG_INTEL_INGEST_KEY')!,
  }),
});
```

## Manual capture

```ts
import { Injectable } from '@nestjs/common';
import { InjectBugIntel, BugIntelClient, parseStack } from '@bug-intel/sdk-nestjs';

@Injectable()
export class PaymentsService {
  constructor(@InjectBugIntel() private readonly bugIntel: BugIntelClient) {}

  async charge(): Promise<void> {
    try {
      // ...
    } catch (err) {
      this.bugIntel.capture({
        type: 'exception',
        message: (err as Error).message,
        errorType: (err as Error).name,
        stack: parseStack((err as Error).stack),
      });
      throw err;
    }
  }
}
```

## Options

| option | default | description |
| --- | --- | --- |
| `endpoint` | required | backend base URL |
| `apiKey` | required | ingest API key |
| `environment` | `process.env.NODE_ENV \|\| 'production'` | environment label |
| `release` | — | release/version string |
| `commitSha` | — | git commit SHA |
| `enabled` | `true` | turn the SDK off without removing it |
| `batchMaxEvents` | `50` | flush when batch reaches this many events |
| `batchMaxBytes` | `65536` | hard cap on batch JSON byte size |
| `flushIntervalMs` | `5000` | periodic flush interval |
| `maxQueueSize` | `1000` | hard cap on in-memory queue (oldest dropped) |
| `ignoreRoutes` | `[/^\/healthz$/, /^\/readyz$/, /^\/metrics$/]` | drop matching routes |
| `ignoreStatusCodes` | `[]` | never capture these statuses |
| `capture4xx` | `false` | opt in to capturing 4xx as `failed_request` |
| `slowRequestThresholdMs` | `2000` | latency threshold for `slow_request` |
| `redaction` | safe defaults | override deny-lists / patterns |
| `onError` | noop | called when the SDK itself errors (never rethrows) |

## What's captured

The SDK is a **capture + ship** client, not a logger.

| Captured | Dropped |
| --- | --- |
| Thrown exceptions (HTTP and non-HTTP) | `info`/`debug` logs |
| Responses with status ≥ 500 | Successful responses |
| Responses with status 4xx (only if `capture4xx: true`) | Health-check / metrics routes |
| Requests slower than `slowRequestThresholdMs` | Routes matching `ignoreRoutes` |
| Manual `client.capture(...)` calls | — |

Every event is enriched with: SDK version, runtime, `release` / `commitSha`, `environment`, route, method, status, latency.

## Redaction

Sensitive data is removed **before the request leaves your process**.

- Default key deny-list: `password`, `token`, `secret`, `cookie`, `authorization`, `x-api-key`, `set-cookie`, `apiKey`, `accessToken`, `refreshToken`, `ssn`, `creditCard`.
- Default value patterns: emails, card-like sequences, SSN-like sequences, JWTs, bearer tokens.
- Hard string truncation at `redaction.maxStringLength` (default 1000).
- Recursive object walk capped at `redaction.maxDepth` (default 6).

Override per-app:

```ts
BugIntelModule.forRoot({
  // ...
  redaction: {
    keyDenyList: [/password/i, /secret/i, /^x-internal-/i],
    maxStringLength: 500,
  },
});
```

The backend applies a second redaction pass before persisting (defense in depth).

## Production safety

- All capture paths are wrapped in `try/catch`.
- Network failures, 5xx responses, and 429 open a **15-second circuit breaker**; events are re-queued, not dropped.
- Buffer is bounded; oldest events drop first.
- The exception filter delegates to `BaseExceptionFilter`, so user-visible behavior is unchanged.

## Graceful shutdown

The module attaches handlers for `SIGTERM`, `SIGINT`, and `beforeExit` that call `client.shutdown()` (final flush + cleanup). If you bypass Nest's lifecycle, call it yourself:

```ts
const client = app.get<BugIntelClient>(BUG_INTEL_CLIENT);
await client.shutdown();
```

## Disabling in tests

```ts
BugIntelModule.forRoot({
  endpoint: 'http://localhost',
  apiKey: 'test',
  enabled: false,
});
```

## License

MIT
