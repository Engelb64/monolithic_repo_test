import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsNumber, IsObject, IsOptional, ValidateNested } from "class-validator";

import { PeriodDataSegmentDto } from "./period-data-segment.dto";

export class TotalSpentDto {
  @ApiProperty({
    type: PeriodDataSegmentDto,
  })
  @IsObject()
  @ValidateNested()
  @Type(() => PeriodDataSegmentDto)
  currentPeriod: PeriodDataSegmentDto;

  @ApiProperty({
    type: PeriodDataSegmentDto,
  })
  @IsObject()
  @ValidateNested()
  @Type(() => PeriodDataSegmentDto)
  previousPeriod: PeriodDataSegmentDto;

  @ApiProperty({
    type: Number,
    nullable: true,
  })
  @IsNumber()
  @IsOptional()
  percentChange: number | null;

  constructor() {
    this.currentPeriod = new PeriodDataSegmentDto();
    this.previousPeriod = new PeriodDataSegmentDto();
    this.percentChange = null;
  }
}
