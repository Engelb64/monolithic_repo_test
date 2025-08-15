import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Entity, Table } from "dynamodb-toolbox";

import { DYNAMO_DB_DOCUMENT_CLIENT } from "@core/nestjs-shared";

export type FilterSchema = {
  ID: string;
  name: string;
  property: string;
  values: string[];
};

export type ViewSchema = {
  PK: string;
  SK: string;
  endDate: string;
  entityType: string;
  filters: FilterSchema[];
  name: string;
  startDate: string;
};

@Injectable()
export class ViewsRepository {
  public readonly table: ReturnType<typeof this.initTable>;
  public readonly entity: ReturnType<typeof this.initEntity>;

  constructor(
    @Inject(DYNAMO_DB_DOCUMENT_CLIENT)
    private readonly dynamoDbDocumentClient: DynamoDBDocumentClient,
    private readonly configService: ConfigService,
  ) {
    this.table = this.initTable();
    this.entity = this.initEntity();
  }

  private initTable() {
    const env = this.configService.get<string>("CID_DB_ENV")!;
    const tableName = `insightsviewconfigurator-views_${env}`;
    return new Table({
      name: tableName,
      partitionKey: "PK",
      sortKey: "SK",
      entityField: "entityType",
      attributes: {
        PK: "string",
        SK: "string",
        name: "string",
        startDate: "string",
        endDate: "string",
        filters: "list",
      },
      DocumentClient: this.dynamoDbDocumentClient,
    });
  }

  private initEntity() {
    return new Entity({
      name: "INSIGHTS_VIEW", // entityType
      attributes: {
        PK: { partitionKey: true, type: "string" },
        SK: { sortKey: true, type: "string" },
        name: { type: "string" },
        startDate: { type: "string" },
        endDate: { type: "string" },
        filters: { type: "list" },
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
