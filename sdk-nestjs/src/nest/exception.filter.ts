import { ArgumentsHost, Catch, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { BugIntelClient } from '../client';
import { BUG_INTEL_CLIENT } from './tokens';
import { extractErrorType, extractMessage, parseStack } from '../stack-parser';

@Catch()
@Injectable()
export class BugIntelExceptionFilter extends BaseExceptionFilter {
  constructor(
    httpAdapterHost: HttpAdapterHost,
    @Inject(BUG_INTEL_CLIENT) private readonly client: BugIntelClient,
  ) {
    super(httpAdapterHost.httpAdapter);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    try {
      this.report(exception, host);
    } catch {
      // SDK never throws from the filter path.
    }
    super.catch(exception, host);
  }

  private report(exception: unknown, host: ArgumentsHost): void {
    const httpCtx = host.switchToHttp();
    const req = httpCtx.getRequest();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    if (this.client.shouldIgnoreRoute(req?.route?.path ?? req?.url)) return;
    if (!this.client.shouldCaptureStatus(status)) return;

    this.client.capture({
      type: 'exception',
      level: 'error',
      errorType: extractErrorType(exception),
      message: extractMessage(exception),
      stack: parseStack(extractStack(exception)),
      requestContext: {
        method: req?.method,
        route: req?.route?.path ?? req?.url,
        url: req?.originalUrl ?? req?.url,
        statusCode: status,
        userAgent: req?.headers?.['user-agent'],
      },
    });
  }
}

function extractStack(err: unknown): string | undefined {
  if (err instanceof Error) return err.stack;
  if (err && typeof err === 'object' && 'stack' in err && typeof (err as { stack?: unknown }).stack === 'string') {
    return (err as { stack: string }).stack;
  }
  return undefined;
}
