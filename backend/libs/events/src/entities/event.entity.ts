import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { EventLevel, EventType, RequestContext, StackFrame } from '@app/common';
import { Project, Environment, Release } from '@app/projects';

@Entity({ name: 'events' })
@Index(['projectId', 'fingerprint', 'receivedAt'])
@Index(['projectId', 'receivedAt'])
@Index(['clientEventId'], { unique: true, where: '"clientEventId" IS NOT NULL' })
export class EventEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  projectId!: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project?: Project;

  @Column({ type: 'uuid', nullable: true })
  environmentId!: string | null;

  @ManyToOne(() => Environment, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'environmentId' })
  environment?: Environment | null;

  @Column({ type: 'uuid', nullable: true })
  releaseId!: string | null;

  @ManyToOne(() => Release, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'releaseId' })
  release?: Release | null;

  @Column({ type: 'varchar', length: 64 })
  fingerprint!: string;

  @Column({ type: 'varchar', length: 32 })
  type!: EventType;

  @Column({ type: 'varchar', length: 16, default: 'error' })
  level!: EventLevel;

  @Column({ type: 'varchar', length: 200, nullable: true })
  errorType!: string | null;

  @Column({ type: 'text' })
  message!: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  stack!: StackFrame[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  requestContext!: RequestContext;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  redactedPayload!: Record<string, unknown>;

  @Column({ type: 'varchar', length: 64, nullable: true })
  clientEventId!: string | null;

  @Column({ type: 'timestamptz' })
  receivedAt!: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
