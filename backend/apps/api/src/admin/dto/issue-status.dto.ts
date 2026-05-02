import { IsIn } from 'class-validator';
import { IssueStatus } from '@app/common';

export class UpdateIssueStatusDto {
  @IsIn(['open', 'resolved', 'ignored'])
  status!: IssueStatus;
}
