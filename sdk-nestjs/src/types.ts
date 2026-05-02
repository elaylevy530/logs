export type EventType = 'exception' | 'failed_request' | 'slow_request';

export type EventLevel = 'error' | 'warning' | 'info';

export interface StackFrame {
  function?: string;
  file?: string;
  lineno?: number;
  colno?: number;
  inApp?: boolean;
}

export interface RequestContext {
  route?: string;
  method?: string;
  statusCode?: number;
  latencyMs?: number;
  url?: string;
  userAgent?: string;
}

export interface BugIntelEvent {
  type: EventType;
  level?: EventLevel;
  clientEventId?: string;
  errorType?: string | null;
  message: string;
  stack?: StackFrame[];
  requestContext?: RequestContext;
  environment?: string;
  release?: string;
  commitSha?: string;
  occurredAt?: string;
  payload?: Record<string, unknown>;
}

export interface BugIntelOptions {
  endpoint: string;
  apiKey: string;
  environment?: string;
  release?: string;
  commitSha?: string;
  enabled?: boolean;
  batchMaxEvents?: number;
  batchMaxBytes?: number;
  flushIntervalMs?: number;
  maxQueueSize?: number;
  ignoreRoutes?: (string | RegExp)[];
  ignoreStatusCodes?: number[];
  capture4xx?: boolean;
  slowRequestThresholdMs?: number;
  redaction?: Partial<RedactionConfig>;
  onError?: (err: Error) => void;
}

export interface RedactionConfig {
  keyDenyList: RegExp[];
  valuePatterns: RegExp[];
  maxStringLength: number;
  maxDepth: number;
  redactedToken: string;
}
