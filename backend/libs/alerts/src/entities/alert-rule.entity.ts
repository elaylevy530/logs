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
import { SeverityTier } from '@app/common';
import { Project } from '@app/projects';

export interface AlertRuleConditions {
  minTier: SeverityTier;
  minOccurrences: number;
  windowMinutes: number;
}

@Entity({ name: 'alert_rules' })
@Index(['projectId', 'enabled'])
export class AlertRule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  projectId!: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project?: Project;

  @Column({ type: 'varchar', length: 200, default: 'default' })
  name!: string;

  @Column({ type: 'jsonb' })
  conditions!: AlertRuleConditions;

  @Column({ type: 'integer', default: 30 })
  cooldownMinutes!: number;

  @Column({ type: 'boolean', default: true })
  enabled!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
