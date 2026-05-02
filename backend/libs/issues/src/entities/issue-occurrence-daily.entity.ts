import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Issue } from './issue.entity';

@Entity({ name: 'issue_occurrence_daily' })
@Index(['issueId', 'day'], { unique: true })
export class IssueOccurrenceDaily {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  issueId!: string;

  @ManyToOne(() => Issue, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'issueId' })
  issue?: Issue;

  @Column({ type: 'date' })
  day!: string;

  @Column({ type: 'integer', default: 0 })
  count!: number;

  @Column({ type: 'integer', nullable: true })
  p95LatencyMs!: number | null;
}
