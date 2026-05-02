import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { BugIntelClient } from '../client';
import { BUG_INTEL_CLIENT } from './tokens';

@Injectable()
export class BugIntelContextInterceptor implements NestInterceptor {
  constructor(@Inject(BUG_INTEL_CLIENT) private readonly client: BugIntelClient) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();

    const startedAt = Date.now();
    const req = ctx.switchToHttp().getRequest();
    const route: string | undefined = req?.route?.path ?? req?.url;

    if (this.client.shouldIgnoreRoute(route)) return next.handle();

    return next.handle().pipe(
      tap({
        next: () => this.observeSuccess(ctx, startedAt, req, route),
        error: (err) => this.observeError(err, startedAt, req, route),
      }),
    );
  }

  private observeSuccess(
    ctx: ExecutionContext,
    startedAt: number,
    req: { method?: string; originalUrl?: string; url?: string; headers?: Record<string, string | undefined> },
    route: string | undefined,
  ): void {
    const latencyMs = Date.now() - startedAt;
    const res = ctx.switchToHttp().getResponse();
    const statusCode: number | undefined = res?.statusCode;

    const isFailed = statusCode !== undefined && this.client.shouldCaptureStatus(statusCode) && statusCode >= 400;
    const isSlow = this.client.isSlow(latencyMs);

    if (!isFailed && !isSlow) return;

    this.client.capture({
      type: isFailed ? 'failed_request' : 'slow_request',
      level: isFailed ? 'error' : 'warning',
      message: isFailed ? `${statusCode} ${req?.method ?? ''} ${route ?? ''}`.trim() : `slow ${req?.method ?? ''} ${route ?? ''} ${latencyMs}ms`,
      requestContext: {
        method: req?.method,
        route,
        url: req?.originalUrl ?? req?.url,
        statusCode,
        latencyMs,
        userAgent: req?.headers?.['user-agent'],
      },
    });
  }

  private observeError(
    err: unknown,
    startedAt: number,
    req: { method?: string; originalUrl?: string; url?: string; headers?: Record<string, string | undefined> },
    route: string | undefined,
  ): void {
    const latencyMs = Date.now() - startedAt;
    const status = err instanceof HttpException ? err.getStatus() : 500;

    if (!this.client.shouldCaptureStatus(status)) return;

    // Exception capture is primarily handled by the filter; here we only enrich the
    // request context for cases where the filter is not active. Most of the time
    // both will fire; the backend deduplicates by clientEventId.
    if (status >= 500) return; // let the filter cover 5xx exceptions

    if (status >= 400) {
      this.client.capture({
        type: 'failed_request',
        level: 'warning',
        message: `${status} ${req?.method ?? ''} ${route ?? ''}`.trim(),
        requestContext: {
          method: req?.method,
          route,
          url: req?.originalUrl ?? req?.url,
          statusCode: status,
          latencyMs,
          userAgent: req?.headers?.['user-agent'],
        },
      });
    }
  }
}
