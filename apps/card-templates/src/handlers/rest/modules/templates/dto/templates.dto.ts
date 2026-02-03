import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";

import { type TCardBehavior } from "@core/cards-sdk";

export class LimitDto {
  @ApiProperty({
    enum: ["spendingLimit"],
  })
  @IsString()
  @IsIn(["spendingLimit"])
  controlType!: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  cardLimit?: number;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  dailyLimit?: number;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  transactionLimit?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  mccs?: string[];

  @ApiPropertyOptional({ type: () => [MccGroupDto] })
  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => MccGroupDto)
  mccGroups?: MccGroupDto[];
}

export class RestrictDto {
  @ApiProperty({
    enum: ["allow", "deny"],
  })
  @IsString()
  @IsIn(["allow", "deny", "spendingLimit"])
  controlType!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  mccs?: string[];

  @ApiPropertyOptional({ type: () => [MccGroupDto] })
  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => MccGroupDto)
  mccGroups?: MccGroupDto[];
}

export class MccGroupDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ID?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;
}

export class RulesDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional({ type: RestrictDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RestrictDto)
  restrict?: RestrictDto;

  @ApiPropertyOptional({ type: () => [LimitDto] })
  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => LimitDto)
  limit?: LimitDto[];
}

export class UpdateableTemplateDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsBoolean()
  isDefault!: boolean;

  @ApiProperty()
  @IsString()
  @IsIn(["customCycle", "singleTransaction"])
  cardBehavior!: TCardBehavior;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cadence?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  cardLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  dailyLimit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  transactionLimit?: number;

  @ApiPropertyOptional({ type: RulesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RulesDto)
  rules?: RulesDto;
}

export class TemplateDto extends UpdateableTemplateDto {
  @ApiProperty()
  @IsString()
  ID!: string;

  @ApiProperty()
  @IsString()
  orgID!: string;

  @ApiProperty()
  @IsString()
  createdAt!: string;

  @ApiProperty()
  @IsString()
  modifiedAt!: string;

  @ApiProperty()
  @IsString()
  type!: string;
}

export class DeleteCardTemplateParamsDto {
  @ApiProperty({
    description: "Card template id. Must not be empty.",
  })
  @IsNotEmpty()
  @IsString()
  cardTemplateId!: string;
}

export class PatchOperation {
  @ApiProperty({
    description: "The operation to perform (add, replace, or remove)",
    enum: ["add", "replace", "remove"],
  })
  @IsString()
  @IsEnum(["add", "replace", "remove"])
  op!: "add" | "replace" | "remove";

  @ApiProperty({
    description: "The JSON Pointer path specifying the location in the entity",
    type: String,
  })
  @IsString()
  path!: string;

  @ApiProperty({
    description: "The value to be added or replaced. Not used for 'remove' operations",
    type: Object,
    required: false,
  })
  @IsOptional()
  @IsObject()
  value?: unknown;
}

export class SearchDto {
  @IsOptional()
  @IsString()
  prefix?: string;

  @IsOptional()
  limit?: number | string;
}
