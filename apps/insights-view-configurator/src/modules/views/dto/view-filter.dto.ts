import { ApiProperty } from "@nestjs/swagger";
import { IsArray, IsString, IsUUID } from "class-validator";

export class ViewFilterDto {
  @ApiProperty()
  @IsUUID()
  ID!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsString()
  property!: string;

  @ApiProperty()
  @IsArray()
  values!: (string | number)[];
}
