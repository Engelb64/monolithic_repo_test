import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Entity, Table } from "dynamodb-toolbox";

import { IAddress } from "@core/common";
import { DYNAMO_DB_DOCUMENT_CLIENT } from "@core/nestjs-shared/src/consts";

import { RenewalStatus } from "./dto/reissuance.dto";
import { RemindersSentDto } from "./dto/reminders-sent.dto";
import { ShippingPreference } from "./dto/shipping-preference.dto";

export type ICardReissuanceSchema = {
  "GSI1-PK": string;
  "GSI1-SK": string;
  PK: string;
  SK: string;
  expirationDate: string;
  expirationYYMM: string;
  isActive: boolean;
  orgID: string;
  programID: string;
  renewalStatus: RenewalStatus;
  centralAddress?: IAddress;
  remindersSent?: RemindersSentDto;
  shippingPreference?: {
    completedBy: string[];
    lastUpdated: string;
    preference: ShippingPreference;
  };
};

@Injectable()
export class ReissuanceRepository {
  private env: string;
  private tableName: string;

  public readonly table: ReturnType<typeof this.initTable>;
  public readonly entity: ReturnType<typeof this.initEntity>;

  constructor(
    @Inject(DYNAMO_DB_DOCUMENT_CLIENT)
    private readonly dynamoDbDocumentClient: DynamoDBDocumentClient,
    private readonly configService: ConfigService,
  ) {
    this.env = this.configService.get<string>("CID_DB_ENV")!;
    this.tableName = `card-reissuance-management_${this.env}`;
    this.table = this.initTable();
    this.entity = this.initEntity();
  }

  private initTable() {
    return new Table({
      name: this.tableName,
      partitionKey: "PK",
      sortKey: "SK",
      entityField: "entityType",
      indexes: {
        GSI1: {
          partitionKey: "GSI1-PK",
          sortKey: "GSI1-SK",
        },
      },
      attributes: {
        PK: "string",
        SK: "string",
        "GSI1-PK": "string",
        "GSI1-SK": "string",
        programID: "string",
        renewalStatus: "string",
        centralAddress: "map",
        expirationYYMM: "string",
        expirationDate: "string",
        isActive: "boolean",
        orgID: "string",
        remindersSent: "map",
        shippingPreference: "map",
      },
      DocumentClient: this.dynamoDbDocumentClient,
    });
  }

  private initEntity() {
    return new Entity({
      name: "CARD-REISSUANCE", // entityType
      attributes: {
        PK: { partitionKey: true, type: "string" },
        SK: { sortKey: true, type: "string" },
        "GSI1-PK": { type: "string" },
        "GSI1-SK": { type: "string" },
        programID: { type: "string" },
        renewalStatus: { type: "string" },
        centralAddress: { type: "map" },
        expirationYYMM: { type: "string" },
        expirationDate: { type: "string" },
        isActive: { type: "boolean" },
        orgID: { type: "string" },
        shippingPreference: { type: "map" },
        remindersSent: { type: "map" },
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
