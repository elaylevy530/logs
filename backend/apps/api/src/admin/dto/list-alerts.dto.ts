import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { AlertStatus } from '@app/common';

export class ListAlertsQueryDto {
  @IsOptional()
  @IsIn(['new', 'acknowledged', 'resolved'])
  status?: AlertStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit: number = 50;

  @IsOptional()
  @IsString()
  cursor?: string;
}
