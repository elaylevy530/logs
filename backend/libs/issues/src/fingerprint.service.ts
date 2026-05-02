import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { EventType, RequestContext, StackFrame } from '@app/common';

export interface FingerprintInput {
  type: EventType;
  errorType?: string | null;
  message?: string;
  stack?: StackFrame[];
  requestContext?: RequestContext;
}

@Injectable()
export class FingerprintService {
  static readonly VERSION = 1;
  private static readonly TOP_FRAMES = 5;

  compute(input: FingerprintInput): string {
    const parts: string[] = [`v${FingerprintService.VERSION}`, input.type];

    if (input.type === 'exception') {
      parts.push(input.errorType ?? 'UnknownError');
      parts.push(this.normalizedFrames(input.stack ?? []));
      // For exceptions without a stack, fall back to a normalized message.
      if (!input.stack || input.stack.length === 0) {
        parts.push(this.normalizedMessage(input.message ?? ''));
      }
    } else {
      const ctx = input.requestContext ?? {};
      parts.push(ctx.method ?? 'GET');
      parts.push(this.normalizedRoute(ctx.route ?? ctx.url ?? '/'));
      if (input.type === 'failed_request') {
        parts.push(String(ctx.statusCode ?? 0));
      }
    }

    return createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 32);
  }

  private normalizedFrames(stack: StackFrame[]): string {
    const inApp = stack.filter((f) => f.inApp !== false);
    const frames = (inApp.length > 0 ? inApp : stack).slice(0, FingerprintService.TOP_FRAMES);
    return frames
      .map((f) => `${f.function ?? '?'}@${this.normalizedFile(f.file ?? '')}:${f.lineno ?? 0}`)
      .join('>');
  }

  private normalizedFile(file: string): string {
    if (!file) return '';
    return file
      .replace(/^[a-zA-Z]:[\\/]/, '/')
      .replace(/\\/g, '/')
      .replace(/.*\/(node_modules|src|dist|app)\//, '$1/')
      .replace(/\?.*$/, '')
      .replace(/\.(min\.)?[tj]sx?$/, '');
  }

  private normalizedRoute(route: string): string {
    return route
      .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, ':uuid')
      .replace(/\/\d+(?=\/|$)/g, '/:id')
      .replace(/\?.*$/, '');
  }

  private normalizedMessage(message: string): string {
    return message
      .replace(/\b\d+\b/g, '0')
      .replace(/0x[0-9a-f]+/gi, '0x0')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);
  }
}
