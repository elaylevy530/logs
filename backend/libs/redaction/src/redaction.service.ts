import { Injectable } from '@nestjs/common';
import { DEFAULT_REDACTOR_CONFIG, RedactorConfig, redact } from './redactor';

@Injectable()
export class RedactionService {
  private config: RedactorConfig = DEFAULT_REDACTOR_CONFIG;

  redact<T = unknown>(input: T): T {
    return redact(input, this.config) as T;
  }

  setConfig(config: Partial<RedactorConfig>): void {
    this.config = { ...this.config, ...config };
  }
}
