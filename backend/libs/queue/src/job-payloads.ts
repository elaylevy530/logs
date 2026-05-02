import { EventLevel, EventType, RequestContext, StackFrame } from '@app/common';

export interface EventProcessJobPayload {
  projectId: string;
  environmentName?: string;
  releaseVersion?: string;
  releaseCommitSha?: string;
  clientEventId?: string;
  receivedAt: string;
  type: EventType;
  level?: EventLevel;
  errorType?: string | null;
  message: string;
  stack?: StackFrame[];
  requestContext?: RequestContext;
  redactedPayload?: Record<string, unknown>;
}

export interface IssueScoreJobPayload {
  projectId: string;
  issueId: string;
  triggerOccurredAt: string;
}

export interface AlertEvaluateJobPayload {
  projectId: string;
  issueId: string;
  triggerOccurredAt: string;
}
