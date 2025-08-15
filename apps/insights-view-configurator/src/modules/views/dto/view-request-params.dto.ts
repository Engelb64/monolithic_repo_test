import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, IsUUID } from "class-validator";

export class ViewRequestParamsDto {
  @ApiProperty({
    description: 'ID of the view. Must not be empty or "default".',
    example: "view123",
  })
  @IsNotEmpty()
  @IsString()
  @IsUUID()
  viewId!: string;
}
