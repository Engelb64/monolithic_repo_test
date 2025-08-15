import { IsDate, IsInt, IsOptional, IsString } from "class-validator";

export class TinybirdExpenseDto {
  @IsString()
  ID!: string;

  @IsString()
  orgID!: string;

  @IsInt()
  amount!: number;

  @IsOptional()
  @IsString()
  areSplitsInDraft?: string;

  @IsOptional()
  @IsString()
  costCenterID?: string;

  @IsOptional()
  @IsString()
  costCenterName?: string;

  @IsOptional()
  @IsInt()
  co2Emissions?: number;

  @IsOptional()
  @IsString()
  customFields?: string;

  @IsDate()
  dateTime!: Date;

  @IsOptional()
  @IsString()
  expenseTypeID?: string;

  @IsOptional()
  @IsString()
  expenseTypeName?: string;

  @IsOptional()
  @IsString()
  bookingType?: string;

  @IsOptional()
  @IsString()
  bookingPlatform?: string;

  @IsString()
  isCompliant!: string;

  @IsOptional()
  @IsString()
  hasPersonalSplits?: string;

  @IsOptional()
  @IsString()
  hasSplits?: string;

  @IsOptional()
  @IsString()
  hasTravelRelatedMerchant?: string;

  @IsOptional()
  @IsString()
  isASplit?: string;

  @IsOptional()
  @IsString()
  isApproved?: string;

  @IsOptional()
  @IsString()
  isMileage?: string;

  @IsOptional()
  @IsString()
  isOOP?: string;

  @IsOptional()
  @IsString()
  isPersonal?: string;

  @IsOptional()
  @IsString()
  isTransactionSettled?: string;

  @IsDate()
  lastEventTimeStamp!: Date;

  //TODO: once we're using the new merchant attributes, we can remove this from here and the tinybird schema
  @IsOptional()
  @IsString()
  merchant?: string;

  @IsOptional()
  @IsString()
  merchantCategoryCode?: string;

  @IsOptional()
  @IsString()
  merchantData?: string;

  @IsOptional()
  @IsString()
  merchantID?: string;

  @IsOptional()
  @IsString()
  merchantLogo?: string;

  @IsOptional()
  @IsString()
  merchantName?: string;

  @IsOptional()
  @IsString()
  parentID?: string;

  @IsOptional()
  @IsString()
  paymentType?: string;

  @IsDate()
  postedDateTime!: Date;

  @IsOptional()
  @IsString()
  purpose?: string;

  @IsOptional()
  @IsDate()
  rejectedDateTime?: Date;

  @IsString()
  status!: string;

  @IsOptional()
  @IsString()
  transactionID?: string;

  @IsOptional()
  @IsString()
  travelerID?: string;

  @IsOptional()
  @IsString()
  tripID?: string;

  @IsString()
  userFirstName!: string;

  @IsString()
  userFullName!: string;

  @IsString()
  userID!: string;

  @IsString()
  userLastName!: string;
}

export class TinybirdAppendResponse {
  @IsInt()
  successful_rows!: number;

  @IsInt()
  quarantined_rows!: number;
}
