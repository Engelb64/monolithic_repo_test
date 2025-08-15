import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString } from "class-validator";

export class ReissuanceByProgramRequestParamsDto {
  @ApiProperty({
    description: "card programID of the organization. Must not be empty.",
    example: "abc|a-123",
  })
  @IsNotEmpty()
  @IsString()
  programID!: string;
}

export class ReissuanceByDateParamsDto {
  @ApiProperty({
    description: "expiration of the card program in YYMM format. Must not be empty.",
    example: "3012",
  })
  @IsNotEmpty()
  @IsString()
  expiration!: string;
}
