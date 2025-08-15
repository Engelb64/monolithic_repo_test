import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Entity, Table } from "dynamodb-toolbox";

import { DYNAMO_DB_DOCUMENT_CLIENT } from "@core/nestjs-shared/src/consts";

export type IEntitlementBaseUserSchema = {
  PK: string;
  SK: string;
};

export type IEntitlementUserSchema = {
  "GSI2-PK": string;
  "GSI2-SK": string;
  firstName: string;
  lastName: string;
  orgID: string;
  userID: string;
} & IEntitlementBaseUserSchema;

export type IUpdateEntitlementUserSchema = {
  "GSI2-PK"?: string;
  "GSI2-SK"?: string;
  firstName?: string;
  lastName?: string;
  orgID?: string;
  userID?: string;
} & IEntitlementBaseUserSchema;

@Injectable()
export class UserRepository {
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
    this.tableName = `entitlements-db_${this.env}`;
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
        GSI2: {
          partitionKey: "GSI2-PK",
          sortKey: "GSI2-SK",
        },
      },
      attributes: {
        PK: "string",
        SK: "string",
        orgID: "string",
        firstName: "string",
        lastName: "string",
        userID: { type: "string" },
      },
      DocumentClient: this.dynamoDbDocumentClient,
    });
  }

  private initEntity() {
    return new Entity({
      name: "USER", // entityType
      attributes: {
        PK: { partitionKey: true, type: "string" },
        SK: { sortKey: true, type: "string" },
        "GSI2-PK": { type: "string" },
        "GSI2-SK": { type: "string" },
        orgID: { type: "string" },
        firstName: { type: "string" },
        lastName: { type: "string" },
        userID: { type: "string" },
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

export type UserEntityType = typeof UserRepository.prototype.entity;
