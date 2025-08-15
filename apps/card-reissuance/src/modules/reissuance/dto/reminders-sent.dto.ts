import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";

import { CardReissuanceReminders } from "@core/common";

export type AllowedReminder =
  (typeof CardReissuanceReminders)[keyof typeof CardReissuanceReminders];
export class RemindersSentDto {
  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "start-card-reissuance-process"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "end-card-reissuance-process"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "email-address-verification-ending"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "email-cards-renewed"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "email-new-expiration-detected"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "email-set-shipping-preference-reminder"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "email-set-shipping-preference-selection"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "email-shipping-confirmation"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "push-approaching-new-expiration-spender"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "push-approaching-new-expiration-spender-reminder"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "push-card-renewal-notification"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "push-did-receive-card"?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  "push-new-expiration-detected"?: string;
}
