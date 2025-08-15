import { ApiProperty } from "@nestjs/swagger";
import { IsNumber, IsString } from "class-validator";

export class PieChartDataSegmentDto {
  @ApiProperty()
  @IsNumber()
  value!: number;

  @ApiProperty()
  @IsString()
  label!: string;

  @ApiProperty()
  @IsNumber()
  total!: number;
}
