import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { EventLevel, EventType } from '@app/common';

export class StackFrameDto {
  @IsOptional() @IsString() @MaxLength(200) function?: string;
  @IsOptional() @IsString() @MaxLength(500) file?: string;
  @IsOptional() @IsInt() @Min(0) lineno?: number;
  @IsOptional() @IsInt() @Min(0) colno?: number;
  @IsOptional() inApp?: boolean;
}

export class RequestContextDto {
  @IsOptional() @IsString() @MaxLength(500) route?: string;
  @IsOptional() @IsString() @MaxLength(10) method?: string;
  @IsOptional() @IsInt() @Min(0) statusCode?: number;
  @IsOptional() @IsNumber() @Min(0) latencyMs?: number;
  @IsOptional() @IsString() @MaxLength(2000) url?: string;
  @IsOptional() @IsString() @MaxLength(500) userAgent?: string;
}

export class EventDto {
  @IsString()
  @IsIn(['exception', 'failed_request', 'slow_request'])
  type!: EventType;

  @IsOptional()
  @IsString()
  @IsIn(['error', 'warning', 'info'])
  level?: EventLevel;

  @IsOptional() @IsString() @MaxLength(64) clientEventId?: string;

  @IsOptional() @IsString() @MaxLength(200) errorType?: string | null;

  @IsString() @MaxLength(8000) message!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => StackFrameDto)
  stack?: StackFrameDto[];

  @IsOptional() @ValidateNested() @Type(() => RequestContextDto) requestContext?: RequestContextDto;

  @IsOptional() @IsString() @MaxLength(50) environment?: string;

  @IsOptional() @IsString() @MaxLength(100) release?: string;

  @IsOptional() @IsString() @MaxLength(80) commitSha?: string;

  @IsOptional() @IsString() occurredAt?: string;

  @IsOptional() @IsObject() payload?: Record<string, unknown>;
}
