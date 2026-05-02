import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { EventEntity } from './entities/event.entity';

@Injectable()
export class EventsRepository {
  constructor(@InjectRepository(EventEntity) private readonly repo: Repository<EventEntity>) {}

  async insertIdempotent(event: DeepPartial<EventEntity>): Promise<EventEntity | null> {
    try {
      const saved = await this.repo
        .createQueryBuilder()
        .insert()
        .into(EventEntity)
        .values(event as QueryDeepPartialEntity<EventEntity>)
        .orIgnore()
        .returning('*')
        .execute();
      const row = saved.raw?.[0];
      return row ? (this.repo.create(row as DeepPartial<EventEntity>) as EventEntity) : null;
    } catch {
      return null;
    }
  }

  async findRecentForIssue(projectId: string, fingerprint: string, limit = 50): Promise<EventEntity[]> {
    return this.repo.find({
      where: { projectId, fingerprint },
      order: { receivedAt: 'DESC' },
      take: limit,
    });
  }

  async countSince(projectId: string, fingerprint: string, since: Date): Promise<number> {
    return this.repo
      .createQueryBuilder('e')
      .where('e.projectId = :projectId', { projectId })
      .andWhere('e.fingerprint = :fp', { fp: fingerprint })
      .andWhere('e.receivedAt >= :since', { since })
      .getCount();
  }
}
