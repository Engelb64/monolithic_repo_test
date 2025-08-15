import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsNumber, IsOptional, IsString } from "class-validator";

import { BookingType } from "@core/center-sdk";

export class PeriodDataSegmentDto {
  @ApiProperty()
  @IsNumber()
  total: number;

  @ApiProperty({
    required: false,
  })
  @IsNumber()
  @IsOptional()
  onPlatform?: number;

  @ApiProperty({
    required: false,
  })
  @IsNumber()
  @IsOptional()
  offPlatform?: number;

  @ApiProperty({
    required: false,
  })
  @IsString()
  @IsOptional()
  bgColor?: string;

  @ApiProperty({
    required: false,
  })
  @IsString()
  @IsOptional()
  logo?: string;

  @ApiProperty({
    enum: BookingType,
    required: false,
  })
  @IsEnum(BookingType)
  @IsOptional()
  bookingType?: string;

  constructor() {
    this.total = 0;
  }
}
