import { BugIntelClient } from '../client';
import { extractErrorType, extractMessage, parseStack } from '../stack-parser';

let installed = false;

export function installProcessHooks(client: BugIntelClient): void {
  if (installed) return;
  installed = true;

  process.on('uncaughtException', (err) => {
    try {
      client.capture({
        type: 'exception',
        level: 'error',
        errorType: extractErrorType(err),
        message: extractMessage(err),
        stack: parseStack(err.stack),
      });
      void client.flush();
    } catch {
      // never propagate from a global hook
    }
  });

  process.on('unhandledRejection', (reason) => {
    try {
      client.capture({
        type: 'exception',
        level: 'error',
        errorType: extractErrorType(reason),
        message: extractMessage(reason, 'Unhandled promise rejection'),
        stack: parseStack(reason instanceof Error ? reason.stack : undefined),
      });
    } catch {
      // never propagate from a global hook
    }
  });

  const flushOnExit = (): void => {
    void client.shutdown();
  };
  process.once('SIGTERM', flushOnExit);
  process.once('SIGINT', flushOnExit);
  process.once('beforeExit', flushOnExit);
}
