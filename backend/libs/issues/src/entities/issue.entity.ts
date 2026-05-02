import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { EventType, IssueStatus, SeverityTier } from '@app/common';
import { Project } from '@app/projects';

@Entity({ name: 'issues' })
@Index(['projectId', 'fingerprint'], { unique: true })
@Index(['projectId', 'status', 'lastSeenAt'])
export class Issue {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  projectId!: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project?: Project;

  @Column({ type: 'varchar', length: 64 })
  fingerprint!: string;

  @Column({ type: 'varchar', length: 32 })
  type!: EventType;

  @Column({ type: 'varchar', length: 200, nullable: true })
  errorType!: string | null;

  @Column({ type: 'varchar', length: 500 })
  title!: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: IssueStatus;

  @Column({ type: 'timestamptz' })
  firstSeenAt!: Date;

  @Column({ type: 'timestamptz' })
  lastSeenAt!: Date;

  @Column({ type: 'bigint', default: 0 })
  occurrenceCount!: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  affectedReleases!: string[];

  @Column({ type: 'integer', default: 0 })
  severityScore!: number;

  @Column({ type: 'varchar', length: 16, default: 'low' })
  severityTier!: SeverityTier;

  @Column({ type: 'timestamptz', nullable: true })
  lastScoredAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
