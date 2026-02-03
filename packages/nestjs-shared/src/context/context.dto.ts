import { Context } from "aws-lambda";
import { Type } from "class-transformer";
import { IsArray, IsObject, IsOptional, IsString, ValidateNested } from "class-validator";

class CostCenterDto {
  @IsString()
  @IsOptional()
  ID!: string;

  @IsString()
  @IsOptional()
  name!: string;
}

class InsightsViewerDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CostCenterDto)
  costCenters!: CostCenterDto[];
}

export class User {
  @IsString()
  emailAddress!: string;

  @IsString()
  firstName!: string;

  @IsString()
  ID!: string;

  @IsString()
  lastName!: string;

  @IsString()
  loginID!: string;

  @IsObject()
  @ValidateNested()
  @Type(() => InsightsViewerDto)
  insightsViewerOf!: InsightsViewerDto;

  @IsString()
  orgID!: string;

  @IsString({ each: true })
  roles!: string[];

  @IsString({ each: true })
  permissions!: string[];

  @IsString({ each: true })
  toggles!: string[];
}

export class ContextDto {
  public headers?: Record<string, string>;

  public accessToken?: string;

  public alias?: string;

  public requestID?: string;

  public url?: string;

  public accountID?: string;

  public lambdaContext?: Context;

  public service?: string;

  public calledBy?: string[];

  public dryRun?: boolean;

  public user!: User;
}
