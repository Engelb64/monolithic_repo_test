import { ApiProperty, getSchemaPath } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsArray, IsObject, IsOptional, ValidateNested } from "class-validator";

import { PeriodDataSegmentDto } from "./period-data-segment.dto";
import { PieChartDataSegmentDto } from "./pie-chart-data-segment.dto";
import { SpentByMonthSegmentDto } from "./spent-by-month-segment.dto";
import { TotalSpentDto } from "./total-spent.dto";

export class TravelInsightsDto {
  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  totalSpent?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  airfareSpent?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  carSpent?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  hotelSpent?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  totalTravelers?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: PieChartDataSegmentDto,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ValidateNested()
  @Type(() => PieChartDataSegmentDto)
  spentByPlatform?: PieChartDataSegmentDto[];

  @ApiProperty({
    required: false,
    type: "object",
    additionalProperties: { $ref: getSchemaPath(PeriodDataSegmentDto) },
  })
  @IsOptional()
  @IsObject()
  @ValidateNested({ each: true })
  @Type(() => PeriodDataSegmentDto)
  spentByVendor?: Record<string, PeriodDataSegmentDto>;

  @ApiProperty({
    required: false,
    type: "object",
    additionalProperties: { $ref: getSchemaPath(PeriodDataSegmentDto) },
  })
  @IsOptional()
  @IsObject()
  @ValidateNested({ each: true })
  @Type(() => PeriodDataSegmentDto)
  spentByTraveler?: Record<string, PeriodDataSegmentDto>;

  @ApiProperty({
    required: false,
    type: SpentByMonthSegmentDto,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SpentByMonthSegmentDto)
  spentByMonth?: SpentByMonthSegmentDto[];

  @ApiProperty({
    required: false,
    type: PieChartDataSegmentDto,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ValidateNested()
  @Type(() => PieChartDataSegmentDto)
  policyCompliance?: PieChartDataSegmentDto[];

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  co2Emissions?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  averageCost?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  numberOfBookings?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  rentals?: TotalSpentDto;

  @ApiProperty({
    required: false,
    type: TotalSpentDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TotalSpentDto)
  rideShare?: TotalSpentDto;
}
