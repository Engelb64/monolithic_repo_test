import { ApiProperty } from "@nestjs/swagger";
import { IsArray, IsEnum, IsOptional, IsString } from "class-validator";

export enum ShippingPreference {
  central = "central",
  individual_verified = "individual_verified",
  individual_unverified = "individual_unverified",
}

export class ShippingPreferenceDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
  lastUpdated?: string;

  @ApiProperty({
    enum: ShippingPreference,
  })
  @IsEnum(ShippingPreference)
  preference!: ShippingPreference;

  @ApiProperty()
  @IsOptional()
  @IsArray()
  completedBy?: string[];
}
