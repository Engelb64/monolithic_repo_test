import { ApiProperty } from "@nestjs/swagger";
import { IsNumber, IsString } from "class-validator";

export class SpentByMonthSegmentDto {
  @ApiProperty()
  @IsString()
  date!: string;

  @ApiProperty()
  @IsNumber()
  total!: number;
}
