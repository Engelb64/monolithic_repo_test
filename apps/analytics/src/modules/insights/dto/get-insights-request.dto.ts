import { ApiProperty } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";

export enum ViewName {
  travelAll = "travel-all",
  travelAirfare = "travel-airfare",
  travelHotel = "travel-hotel",
  travelCar = "travel-car",
}

export class InsightsFilterDto {
  @ApiProperty()
  @IsString()
  property!: string;

  @ApiProperty()
  @IsArray()
  values!: string[];
}

export class GetInsightsParamsDto {
  @ApiProperty({
    enum: ViewName,
  })
  @IsEnum(ViewName)
  viewName!: ViewName;
}

export class GetInsightsRequestDto {
  @ApiProperty()
  @IsDateString()
  startDate!: string;

  @ApiProperty()
  @IsDateString()
  endDate!: string;

  @ApiProperty({
    required: false,
    type: InsightsFilterDto,
    isArray: true,
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InsightsFilterDto)
  @Transform(({ value: viewFilter }: { value: InsightsFilterDto[] }): InsightsFilterDto[] =>
    viewFilter ? viewFilter.filter((f) => f.values.length) : [],
  )
  filterParameters?: InsightsFilterDto[];
}
