import { Injectable } from "@nestjs/common";

import { ISmartReceiptsRecord } from "@core/center-sdk";
import { CIDError } from "@core/common";
import { AppLogger, type ContextDto } from "@core/nestjs-shared";

import { DynamoDBRepository, SmartReceiptsSchema } from "./dynamodb.repository";

@Injectable()
export class DynamoDBService {
  constructor(
    private readonly logger: AppLogger,
    private readonly dynamoDBRepository: DynamoDBRepository,
  ) {}

  public async save(ctx: ContextDto, entity: ISmartReceiptsRecord) {
    const {
      approvalCode,
      cardToken,
      controlNumber,
      idMatchNumber,
      internalTransactionNumber,
      last4,
      level2Data,
      postedDateTime,
      product,
      transactionDateTime,
      type,
      ID,
      amountDue,
      env,
      firstName,
      lastName,
      location,
      merchant,
      orgID,
      userID,
      expenseID,
      hasDisallowedMerchant,
      hasForex,
      hasValidDescriptions,
      isTravelRelated,
      canGenerateReceipt,
      complianceConfidenceLevel,
      currencyCode,
      event,
      fuelData,
      merchantData,
      meta,
      nonComplianceReasons,
      receiptData,
      receiptType,
      s3URI,
      travelData,
    } = entity;

    const createParams = {
      PK: `EXPENSEID#${expenseID}`,
      SK: `ORGID#${orgID}`,
      approvalCode,
      cardToken,
      controlNumber,
      idMatchNumber,
      internalTransactionNumber,
      last4,
      level2Data,
      postedDateTime,
      product,
      transactionDateTime,
      type,
      ID,
      amountDue,
      env,
      firstName,
      lastName,
      location,
      merchant,
      orgID,
      userID,
      expenseID,
      hasDisallowedMerchant,
      hasForex,
      hasValidDescriptions,
      isTravelRelated,
      canGenerateReceipt,
      complianceConfidenceLevel,
      currencyCode,
      event,
      fuelData,
      merchantData,
      meta,
      nonComplianceReasons,
      receiptData,
      receiptType,
      s3URI,
      travelData,
    };

    if (expenseID && orgID) {
      try {
        await this.dynamoDBRepository.entity.put(createParams);
        this.logger.verbose(ctx, "finished saving receiptData:", {
          data: createParams,
        });
      } catch (error) {
        this.logger.error(ctx, "Error saving receipt data:", {
          error: CIDError.exposeErrorProperties(error),
        });
        throw error;
      }
    } else {
      this.logger.error(ctx, "Error saving receipt data, entity IDs undefined", { entity });
    }
  }

  public async get(ctx: ContextDto, expenseID: string, orgID: string) {
    const PK = `EXPENSEID#${expenseID}`;
    const SK = `ORGID#${orgID}`;

    try {
      const response = await this.dynamoDBRepository.table.query<SmartReceiptsSchema>(PK, {
        beginsWith: SK,
      });
      this.logger.verbose(ctx, "Retrieving receiptData complete: ", { data: response });
      return response;
    } catch (error) {
      this.logger.error(ctx, "Error getting receipt data:", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    }
  }
}
