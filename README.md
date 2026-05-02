# Bug Intelligence SaaS

Monorepo with two packages:

- `backend/` — NestJS monorepo: API (`apps/api`) + worker (`apps/worker`) + shared libraries.
- `sdk-nestjs/` — npm SDK installed by the developer in their NestJS production app.

The architecture is described in `.cursor/plans/bug_intelligence_saas_architecture_8cc30f8f.plan.md`.

## Components

```
sdk (in customer's app) ──> /v1/events/batch ──> [Redis queue] ──> worker ──> Postgres
                                                                                │
                                  customer's admin UI <── /v1/admin/alerts ────┘
```

## Backend

### Prerequisites

- Node.js 18+
- Postgres 14+
- Redis 6+

### Install + run

```bash
cd backend
npm install
cp .env.example .env
# edit .env with your DB / Redis credentials

npm run migration:run
npm run start:api:dev      # http://localhost:3000
npm run start:worker:dev   # in a separate terminal
```

### Environment variables

See `backend/.env.example`. Key variables:

- `DATABASE_*` — Postgres connection
- `REDIS_*` — Redis connection
- `INGEST_BATCH_MAX_BYTES` — hard cap on ingestion payload size
- `ISSUE_SCORE_DEBOUNCE_MS` — how long to coalesce score recompute jobs per issue
- `ALERT_DEFAULT_*` — default alert rule thresholds

### Endpoints

Ingestion (requires `x-api-key` with an `ingest` key):

- `POST /v1/events` — single event
- `POST /v1/events/batch` — array of events

Admin (requires `x-api-key` with an `admin` key):

- `GET  /v1/admin/alerts?status=new&limit=50&cursor=…`
- `GET  /v1/admin/alerts/:id`
- `POST /v1/admin/alerts/:id/acknowledge`
- `POST /v1/admin/alerts/:id/resolve`
- `GET  /v1/admin/issues/:id`
- `GET  /v1/admin/issues/:id/events?limit=50`
- `PATCH /v1/admin/issues/:id` — body `{ "status": "open" | "resolved" | "ignored" }`

Health: `GET /healthz`, `GET /readyz`.

### Provisioning a project + keys

For MVP this is a manual operation (CRUD UI is deferred). Use a SQL/admin tool or write a small seed script. Generate keys with `generateApiKey()` from `@app/auth`:

```ts
import { generateApiKey } from '@app/auth';

const ingest = generateApiKey('ingest');
const admin = generateApiKey('admin');
console.log(ingest.plaintext, ingest.hashedKey);
console.log(admin.plaintext, admin.hashedKey);
```

Insert the `hashedKey`, `prefix`, `type`, and `projectId` into the `api_keys` table.

### Folder layout

```
backend/
  apps/
    api/        # ingestion + admin HTTP
    worker/     # BullMQ processors
  libs/
    auth/        projects/    events/      issues/
    severity/    alerts/      redaction/   queue/
    database/    common/
```

## SDK (`sdk-nestjs`)

### Install

```bash
npm install @bug-intel/sdk-nestjs
```

### Usage

```ts
import { Module } from '@nestjs/common';
import { BugIntelModule } from '@bug-intel/sdk-nestjs';

@Module({
  imports: [
    BugIntelModule.forRoot({
      endpoint: process.env.BUG_INTEL_ENDPOINT!, // e.g. https://api.bug-intel.example.com
      apiKey: process.env.BUG_INTEL_INGEST_KEY!,
      environment: process.env.NODE_ENV,
      release: process.env.APP_VERSION,
      commitSha: process.env.GIT_COMMIT,
    }),
  ],
})
export class AppModule {}
```

The module:

- Registers a global `ExceptionFilter` extending `BaseExceptionFilter` (preserves Nest's default error response).
- Registers a global `Interceptor` for request context, failed-request, and slow-request capture.
- Installs `process.on('uncaughtException' | 'unhandledRejection')` hooks for non-HTTP errors.
- Flushes on `SIGTERM`, `SIGINT`, `beforeExit`.

### Manual capture

```ts
import { InjectBugIntel, BugIntelClient } from '@bug-intel/sdk-nestjs';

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

### Options

| option | default | meaning |
| --- | --- | --- |
| `endpoint` | required | backend base URL |
| `apiKey` | required | ingest API key |
| `enabled` | `true` | turn the SDK off without removing it |
| `batchMaxEvents` | `50` | flush when batch reaches this many events |
| `flushIntervalMs` | `5000` | periodic flush interval |
| `maxQueueSize` | `1000` | hard cap on in-memory queue (oldest dropped) |
| `ignoreRoutes` | health/metrics routes | drop matching routes |
| `capture4xx` | `false` | opt in to capturing 4xx as `failed_request` |
| `slowRequestThresholdMs` | `2000` | latency threshold for `slow_request` |
| `redaction` | safe defaults | override deny-lists / patterns |
| `onError` | noop | called when the SDK itself errors (never rethrows) |

### Production safety

The SDK is fail-open by design:

- All capture paths are wrapped in `try/catch`.
- Network failures and 5xx/429 responses open a 15s circuit; events are re-queued.
- Buffer is bounded; oldest events drop first.
- The exception filter delegates to `BaseExceptionFilter`, so user-visible behavior is unchanged.
- Sensitive keys (`password`, `token`, `cookie`, `authorization`, …) and value patterns (emails, card-like, SSN, bearer tokens) are redacted *before* the request leaves the host process.

## Differentiation

Alerts surface inside the developer's own product admin via the `/v1/admin/alerts` API — no extra dashboard to log into. Severity scoring + cooldown + tier thresholds keep alerts intentionally sparse. This is bug intelligence, not a logging platform.
