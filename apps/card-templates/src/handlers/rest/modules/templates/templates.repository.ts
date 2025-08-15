import { DynamoDBDocumentClient, QueryCommandInput } from "@aws-sdk/lib-dynamodb";
import { HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Entity, Table } from "dynamodb-toolbox";

import { ICardTemplatesSchema } from "@core/card-templates-sdk";
import { ContextDto } from "@core/nestjs-shared";
import { DYNAMO_DB_DOCUMENT_CLIENT } from "@core/nestjs-shared/src/consts";

@Injectable()
export class TemplatesRepository {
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
    this.tableName = `card-templates-CardTemplates_${this.env}`;
    this.table = this.initTable();
    this.entity = this.initEntity();
  }

  public getTableName(): string {
    return this.tableName;
  }

  async batchGetEntities(orgID: string, entityIds: string[]) {
    const keys = entityIds.map((id) => {
      return this.entity.getBatch({
        PK: `ORG#${orgID}`,
        SK: `ID#${id}`,
      });
    });

    const response = await this.table.batchGet(keys);

    if (!response?.Responses?.[this.tableName]?.length) {
      return [];
    }
    return response.Responses[this.tableName];
  }

  async getEntitiesByOrgAndName({
    ctx,
    prefix,
    onlyBasicAttributes = false,
  }: {
    ctx: ContextDto;
    onlyBasicAttributes?: boolean;
    prefix?: string;
  }): Promise<{
    items:
      | ICardTemplatesSchema[]
      | { ID: string; isDefault: boolean; name: string; type: string }[];
    totalCount: number;
  }> {
    try {
      const { orgID } = ctx.user;
      const GSI2_PK = `ORG#${orgID}`;

      const expressionAttributeNames: Record<string, string> = {
        "#pk": "PK",
      };
      const expressionAttributeValues: Record<string, string> = {
        ":pk": GSI2_PK,
      };

      let keyConditionExpression = "#pk = :pk";

      if (prefix) {
        const formattedPrefix = `NAME#${prefix}`.toLocaleUpperCase();
        keyConditionExpression += " AND begins_with(#sk, :prefix)";
        expressionAttributeNames["#sk"] = "GSI2-SK";
        expressionAttributeValues[":prefix"] = formattedPrefix;
      }

      const queryInput: QueryCommandInput = {
        TableName: this.tableName,
        IndexName: onlyBasicAttributes ? "GSI1" : "GSI2",
        KeyConditionExpression: keyConditionExpression,
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
      };

      const response = await this.table.query<ICardTemplatesSchema>(GSI2_PK, {}, queryInput);

      const items = response.Items ?? [];

      return {
        items,
        totalCount: response.Count || 0,
      };
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === "ValidationException") {
          throw new HttpException("Invalid query parameters", HttpStatus.BAD_REQUEST);
        }

        throw new HttpException("Failed to query DynamoDB", HttpStatus.INTERNAL_SERVER_ERROR);
      }

      throw new HttpException("Unknown error occurred", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  private initTable() {
    return new Table({
      name: this.tableName,
      partitionKey: "PK",
      sortKey: "SK",
      entityField: "entityType",
      indexes: {
        GSI1: {
          partitionKey: "PK",
          sortKey: "GSI1-SK",
        },
        GSI2: {
          partitionKey: "PK",
          sortKey: "GSI2-SK",
        },
      },
      attributes: {
        PK: "string",
        SK: "string",
        "GSI1-SK": "string",
        "GSI2-SK": "string",
        name: "string",
        description: "string",
        cadence: "string",
        isDefault: "boolean",
        areRulesEnabled: "boolean",
        cardLimit: "number",
        dailyLimit: "number",
        transactionLimit: "number",
        createdAt: "string",
        updatedAt: "string",
        type: "string",
        restrictionType: "string",
        restrictionMccs: "string",
        restrictionMccGroups: "string",
        restrictionExcludedMccs: "string",
        limitRules: "list",
      },
      DocumentClient: this.dynamoDbDocumentClient,
    });
  }

  private initEntity(): Readonly<Entity> {
    return new Entity({
      name: "CARD-TEMPLATE", // entityType
      attributes: {
        PK: { partitionKey: true, type: "string" },
        SK: { sortKey: true, type: "string" },
        "GSI1-SK": { type: "string" },
        "GSI2-SK": { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        cadence: { type: "string" },
        isDefault: { type: "boolean" },
        areRulesEnabled: { type: "boolean" },
        cardLimit: { type: "number" },
        dailyLimit: { type: "number" },
        transactionLimit: { type: "number" },
        createdAt: { type: "string" },
        updatedAt: { type: "string" },
        type: { type: "string" },
        restrictionType: { type: "string" },
        restrictionMccs: { type: "string" },
        restrictionMccGroups: { type: "string" },
        restrictionExcludedMccs: { type: "string" },
        limitRules: { type: "list" },
      },
      created: "createdAt",
      createdAlias: "createdAt",
      modified: "modifiedAt",
      modifiedAlias: "modifiedAt",
      typeAlias: "entityType",
      table: this.table,
    });
  }
}
