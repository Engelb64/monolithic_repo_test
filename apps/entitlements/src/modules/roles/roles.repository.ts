import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Entity, Table } from "dynamodb-toolbox";

import { type Permission } from "@core/access-checker";
import { Constraints, UserPreview } from "@core/entitlements-sdk";
import { DYNAMO_DB_DOCUMENT_CLIENT } from "@core/nestjs-shared/src/consts";

import { GSI1_PK_KEY, GSI1_SK_KEY } from "./dto/role.constants";

export type IEntitlementSchema = {
  [GSI1_PK_KEY]: string;
  [GSI1_SK_KEY]: string;
  deletedAt: string | null;
  isCustom: boolean;
  name: string;
  orgID: string;
  permissions: Permission[];
  roleID: string;
  userCount: number;
} & IEntitlementSchemaGSI;

export type IEntitlementSchemaGSI = {
  PK: string;
  SK: string;
  createdAt: string;
  modifiedAt: string;
  [GSI1_PK_KEY]?: string;
  [GSI1_SK_KEY]?: string;
  constraints?: Constraints;
  deletedAt?: string | null;
  entityType?: string;
  isCustom?: boolean;
  name?: string;
  orgID?: string | undefined;
  permissions?: Permission[];
  roleID?: string;
  userCount?: number;
  userPreviews?: UserPreview[];
};
export type FilterAttribute = keyof IEntitlementSchemaGSI;

export type IUpdateEntitlementSchema = {
  ID: string;
  PK: string;
  SK: string;
  userPreviews: UserPreview[];
  [GSI1_PK_KEY]?: string;
  [GSI1_SK_KEY]?: string;
  constraints?: Constraints;
  name?: string;
  permissions?: string[] | null;
  userCount?: number;
};

export type DynamoToolboxQueryOptions = {
  beginsWith: string;
  filters?: FilterExpression[];
  index?: string;
  limit?: number;
  reverse?: boolean;
  startKey?: { [GSI1_PK_KEY]: string; [GSI1_SK_KEY]: string; PK: string; SK: string };
  where?: (attr: (attribute: FilterAttribute) => any) => any;
};

export type FilterExpression = {
  attr: FilterAttribute;
  beginsWith?: string;
  contains?: string;
  eq?: string | number | bigint | boolean | null;
  exists?: boolean;
};
@Injectable()
export class EntitlementsRepository {
  private env: string;
  public readonly tableName: string;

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
        GSI1: {
          partitionKey: GSI1_PK_KEY,
          sortKey: GSI1_SK_KEY,
        },
      },
      attributes: {
        PK: "string",
        SK: "string",
        [GSI1_PK_KEY]: "string",
        [GSI1_SK_KEY]: "string",
        orgID: "string",
        roleID: "string",
        name: "string",
        permissions: "list",
        constraints: "map",
        isCustom: "boolean",
        userCount: "number",
        userPreviews: "list",
        deletedAt: "string",
      },
      DocumentClient: this.dynamoDbDocumentClient,
    });
  }

  private initEntity() {
    return new Entity({
      name: "ENTITLEMENT", // entityType
      attributes: {
        PK: { partitionKey: true, type: "string" },
        SK: { sortKey: true, type: "string" },
        ID: { type: "string" },
        [GSI1_PK_KEY]: { type: "string" },
        [GSI1_SK_KEY]: { type: "string" },
        orgID: { type: "string" },
        roleID: { type: "string" },
        name: { type: "string" },
        permissions: { type: "list" },
        isCustom: { type: "boolean", default: true },
        constraints: { type: "map" },
        userCount: { type: "number", default: 0 },
        userPreviews: { type: "list" },
        deletedAt: { type: "string", default: null },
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
