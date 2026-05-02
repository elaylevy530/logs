import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Issue } from './entities/issue.entity';
import { IssueOccurrenceDaily } from './entities/issue-occurrence-daily.entity';
import { IssuesService } from './issues.service';
import { FingerprintService } from './fingerprint.service';

@Module({
  imports: [TypeOrmModule.forFeature([Issue, IssueOccurrenceDaily])],
  providers: [IssuesService, FingerprintService],
  exports: [IssuesService, FingerprintService, TypeOrmModule],
})
export class IssuesModule {}
