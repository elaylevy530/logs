export type EventType = 'exception' | 'failed_request' | 'slow_request';

export type EventLevel = 'error' | 'warning' | 'info';

export type IssueStatus = 'open' | 'resolved' | 'ignored';

export type SeverityTier = 'low' | 'medium' | 'high' | 'critical';

export type ApiKeyType = 'ingest' | 'admin';

export type AlertStatus = 'new' | 'acknowledged' | 'resolved';

export interface RequestContext {
  route?: string;
  method?: string;
  statusCode?: number;
  latencyMs?: number;
  url?: string;
  userAgent?: string;
}

export interface StackFrame {
  function?: string;
  file?: string;
  lineno?: number;
  colno?: number;
  inApp?: boolean;
}

export interface ProjectContext {
  organizationId: string;
  projectId: string;
  environmentId?: string;
}
