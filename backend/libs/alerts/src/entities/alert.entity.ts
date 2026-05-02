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
import { AlertStatus, SeverityTier } from '@app/common';
import { Project } from '@app/projects';
import { Issue } from '@app/issues';
import { AlertRule } from './alert-rule.entity';

export interface AlertSnapshot {
  issueTitle: string;
  errorType: string | null;
  severityScore: number;
  severityTier: SeverityTier;
  occurrenceCount: number;
  affectedReleases: string[];
  windowMinutes: number;
  occurrencesInWindow: number;
}

@Entity({ name: 'alerts' })
@Index(['projectId', 'status', 'triggeredAt'])
@Index(['issueId', 'triggeredAt'])
export class Alert {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  projectId!: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project?: Project;

  @Column({ type: 'uuid' })
  issueId!: string;

  @ManyToOne(() => Issue, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'issueId' })
  issue?: Issue;

  @Column({ type: 'uuid', nullable: true })
  ruleId!: string | null;

  @ManyToOne(() => AlertRule, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'ruleId' })
  rule?: AlertRule | null;

  @Column({ type: 'varchar', length: 16 })
  severityTier!: SeverityTier;

  @Column({ type: 'jsonb' })
  snapshot!: AlertSnapshot;

  @Column({ type: 'varchar', length: 20, default: 'new' })
  status!: AlertStatus;

  @Column({ type: 'timestamptz' })
  triggeredAt!: Date;

  @Column({ type: 'varchar', length: 200, nullable: true })
  ackedBy!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  ackedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
