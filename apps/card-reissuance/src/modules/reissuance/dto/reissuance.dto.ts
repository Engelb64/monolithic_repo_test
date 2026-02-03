import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";

import { type CardProgramReissuanceScenariosType } from "@core/cards-sdk";

import { CentralAddressDto } from "./central-address.dto";
import { RemindersSentDto } from "./reminders-sent.dto";
import { ShippingPreferenceDto } from "./shipping-preference.dto";

export enum RenewalStatus {
  prep = "prep", // account has started the reissuance process
  completed = "completed", // account has a new expiry
  none = "none", // account is not in the process
}

export class UpdatableReissuanceShippingPreference {
  @ApiProperty({
    required: true,
    type: ShippingPreferenceDto,
  })
  @IsObject()
  @ValidateNested()
  @Type(() => ShippingPreferenceDto)
  shippingPreference!: ShippingPreferenceDto;

  @ApiProperty({
    required: false,
    type: CentralAddressDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CentralAddressDto)
  centralAddress?: CentralAddressDto;
}

export class TriggerTestDto {
  @ApiProperty({
    required: true,
  })
  @IsString()
  orgID!: string;

  @ApiProperty({
    required: true,
  })
  @IsString()
  programID!: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsArray()
  userIDs?: string[];

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  monthsBeforeExpiry?: number;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsArray()
  receipients?: string[];

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  reminder?: string;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  includeReminders?: boolean;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  scenario?: CardProgramReissuanceScenariosType;

  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  resetSelection?: boolean;
}

export class UpdatableReissuanceDto {
  @ApiProperty({
    required: false,
  })
  @IsOptional()
  @IsString()
  ID?: string;

  @ApiProperty({
    enum: RenewalStatus,
  })
  @IsEnum(RenewalStatus)
  renewalStatus!: RenewalStatus;

  @ApiProperty()
  @IsString()
  expirationYYMM!: string;

  @ApiProperty({
    required: false,
  })
  @IsString()
  previousExpirationYYMM?: string;

  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;

  @ApiProperty({
    required: false,
    type: CentralAddressDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CentralAddressDto)
  centralAddress?: CentralAddressDto;

  @ApiProperty({
    required: false,
    type: ShippingPreferenceDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ShippingPreferenceDto)
  shippingPreference?: ShippingPreferenceDto;

  @ApiProperty({
    required: false,
    type: RemindersSentDto,
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RemindersSentDto)
  remindersSent?: RemindersSentDto;
}

export class ReissuanceDto extends UpdatableReissuanceDto {
  @ApiProperty()
  @IsString()
  programID!: string;

  @ApiProperty()
  @IsString()
  orgID!: string;
}

export type ReissuanceData = {
  expirationDate?: string; // created on the fly on table update
} & ReissuanceDto;

export type ForcedReissuanceData = {
  force: boolean;
  forcedReminder?: string;
  monthsBeforeExpiry?: number;
  overrideReminder?: string;
  // list of userIDs to send email to
  receipients?: string[];
} & ReissuanceDto;
