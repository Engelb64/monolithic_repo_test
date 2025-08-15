import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";

export class CentralAddressDto {
  @ApiProperty()
  @IsString()
  address1!: string;

  @ApiProperty()
  @IsString()
  city!: string;

  @ApiProperty()
  @IsString()
  country!: string;

  @ApiProperty()
  @IsString()
  postalCode!: string;

  @ApiProperty()
  @IsString()
  state!: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  address2?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  address3?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  address4?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  address5?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  taxID?: string;
}
