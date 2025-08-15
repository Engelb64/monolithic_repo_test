import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsArray, IsOptional, IsString, ValidateNested } from "class-validator";

import { ViewFilterDto } from "./view-filter.dto";

export class ViewDto {
  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  ID?: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsString()
  startDate!: string;

  @ApiProperty()
  @IsString()
  endDate!: string;

  @ApiProperty({
    type: ViewFilterDto,
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ViewFilterDto)
  filters!: ViewFilterDto[];
}
