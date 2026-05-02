import { Module } from '@nestjs/common';
import { buildRedisConnection } from './redis-options';
import { QueueService } from './queue.service';
import { QUEUE_CONNECTION_TOKEN } from './tokens';

@Module({
  providers: [
    {
      provide: QUEUE_CONNECTION_TOKEN,
      useFactory: () => buildRedisConnection(),
    },
    QueueService,
  ],
  exports: [QueueService, QUEUE_CONNECTION_TOKEN],
})
export class QueueModule {}
