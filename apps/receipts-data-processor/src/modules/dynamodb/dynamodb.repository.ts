import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Entity, Table } from "dynamodb-toolbox";

import type { ISmartReceiptsRecord } from "@core/center-sdk";
import { AppLogger, DYNAMO_DB_DOCUMENT_CLIENT } from "@core/nestjs-shared";

export type SmartReceiptsSchema = {
  PK: string;
  SK: string;
} & ISmartReceiptsRecord;

export type ReceiptDataSchema = {
  items: ItemSummarySchema[];
  subtotal: number;
  totalAmount: number;
  discounts?: TaxOrFeeSchema[];
  fees?: TaxOrFeeSchema[];
  taxes?: TaxOrFeeSchema[];
  tip?: number;
  totalTaxAmount?: number;
};

export type ItemSummarySchema = {
  description: string;
  grossAmount: number;
  price: number;
  quantity: number;
  totalAmount: number;
  discountAmount?: number | null;
  discountRate?: number;
  goodsOrServices?: "Goods" | "Services";
  taxRate?: number;
  unitOfMeasure?: string;
};

export type TaxOrFeeSchema = {
  amount: number;
  description: string;
  rate?: number;
};

@Injectable()
export class DynamoDBRepository {
  private env: string;
  private RECEIPTS_AUTOMATION_TABLE: string;

  public readonly table: ReturnType<typeof this.initTable>;
  public readonly entity: ReturnType<typeof this.initEntity>;

  constructor(
    @Inject(DYNAMO_DB_DOCUMENT_CLIENT)
    private readonly dynamoDbDocumentClient: DynamoDBDocumentClient,
    private readonly configService: ConfigService,
    private readonly logger: AppLogger,
  ) {
    this.env = this.configService.get<string>("CID_DB_ENV")!;
    this.RECEIPTS_AUTOMATION_TABLE = `receipts-automation_${this.env}`;
    this.table = this.initTable();
    this.entity = this.initEntity();
  }

  private initTable() {
    return new Table({
      name: this.RECEIPTS_AUTOMATION_TABLE,
      partitionKey: "PK",
      sortKey: "SK",
      entityField: "entityType",
      attributes: {
        PK: "string",
        SK: "string",
        approvalCode: "number",
        cardToken: "string",
        controlNumber: "number",
        idMatchNumber: "string",
        internalTransactionNumber: "string",
        last4: "string",
        level2Data: "map",
        postedDateTime: "string",
        product: "list",
        transactionDateTime: "string",
        type: "string",
        ID: "string",
        amountDue: "number",
        env: "string",
        firstName: "string",
        lastName: "string",
        location: "string",
        merchant: "string",
        orgID: "string",
        userID: "string",
        expenseID: "string",
        hasDisallowedMerchant: "boolean",
        hasForex: "boolean",
        hasValidDescriptions: "boolean",
        isTravelRelated: "boolean",
        canGenerateReceipt: "boolean",
        complianceConfidenceLevel: "number",
        currencyCode: "string",
        event: "map",
        fuelData: "list",
        merchantData: "map",
        meta: "map",
        nonComplianceReasons: "list",
        receiptData: "map",
        receiptType: "string",
        s3URI: "string",
        travelData: "map",
      },
      DocumentClient: this.dynamoDbDocumentClient,
    });
  }

  private initEntity() {
    return new Entity({
      name: "RECEIPTS_AUTOMATION", // entityType
      attributes: {
        PK: { partitionKey: true, type: "string" },
        SK: { sortKey: true, type: "string" },
        approvalCode: { type: "number" },
        cardToken: { type: "string" },
        controlNumber: { type: "number" },
        idMatchNumber: { type: "string" },
        internalTransactionNumber: { type: "string" },
        last4: { type: "string" },
        level2Data: { type: "map" },
        postedDateTime: { type: "string" },
        product: { type: "list" },
        transactionDateTime: { type: "string" },
        type: { type: "string" },
        ID: { type: "string" },
        amountDue: { type: "number" },
        env: { type: "string" },
        firstName: { type: "string" },
        lastName: { type: "string" },
        location: { type: "string" },
        merchant: { type: "string" },
        orgID: { type: "string" },
        userID: { type: "string" },
        expenseID: { type: "string" },
        hasDisallowedMerchant: { type: "boolean" },
        hasForex: { type: "boolean" },
        hasValidDescriptions: { type: "boolean" },
        isTravelRelated: { type: "boolean" },
        canGenerateReceipt: { type: "boolean" },
        complianceConfidenceLevel: { type: "number" },
        currencyCode: { type: "string" },
        event: { type: "map" },
        fuelData: { type: "list" },
        merchantData: { type: "map" },
        meta: { type: "map" },
        nonComplianceReasons: { type: "list" },
        receiptData: { type: "map" },
        receiptType: { type: "string" },
        s3URI: { type: "string" },
        travelData: { type: "map" },
      },
      created: "createdAt",
      createdAlias: "createdAt",
      modified: "modifiedAt",
      modifiedAlias: "modifiedAt",
      typeAlias: "entityType",
      table: this.table,
    } as const);
  }
}
