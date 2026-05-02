import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { EventDto } from './event.dto';

export class EventBatchDto {
  @IsOptional() @IsString() @MaxLength(50) sdkVersion?: string;
  @IsOptional() @IsString() @MaxLength(50) sdkName?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => EventDto)
  events!: EventDto[];
}
