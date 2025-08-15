import type { DynamoDB } from "aws-sdk";
import type { PutItemInput, PutItemOutput } from "aws-sdk/clients/dynamodb";
import { v4 } from "uuid";

import type { IContext } from "./interfaces/IContext";
import type { IDynamoClient } from "./interfaces/IDynamoClient";
import type { IDynamoTable } from "./interfaces/IDynamoTable";

export class DynamoTable<T> implements IDynamoTable<T> {
  public readonly tableName: string;
  protected readonly ctx: IContext;
  private hashKeyName: string;
  private rangeKeyName: string | null;

  constructor({
    ctx,
    tableName,
    hashKeyName,
    rangeKeyName = null,
  }: {
    ctx: IContext;
    hashKeyName: string;
    tableName: string;
    rangeKeyName?: string | null;
  }) {
    this.tableName = DynamoTable.getTableName(tableName, ctx);
    this.hashKeyName = hashKeyName;
    this.rangeKeyName = rangeKeyName;
    this.ctx = ctx;
  }

  public static getTableName(baseTableName: string, ctx: IContext): string {
    return `${baseTableName}_${ctx.env}`;
  }

  public getTableName(): string {
    return this.tableName;
  }

  public getDynamoClient(): IDynamoClient {
    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
    return this.ctx.dynamoClient;
  }

  public delete(
    hashKey: string,
    rangeKey: string | null = null,
  ): Promise<DynamoDB.DocumentClient.DeleteItemOutput> {
    const keys: Record<string, any> = {
      [this.hashKeyName]: hashKey,
    };
    if (this.rangeKeyName) {
      keys[this.rangeKeyName] = rangeKey;
    }
    const input: DynamoDB.DocumentClient.DeleteItemInput = {
      TableName: this.tableName,
      Key: keys,
    };

    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
    return this.ctx.dynamoClient.delete(input);
  }

  public get(hashKey: string, rangeKey: string | null = null): Promise<T> {
    return this._get<T>(hashKey, rangeKey);
  }

  public put(item: any, conditionalAttribute?: string): Promise<PutItemOutput> {
    const input: PutItemInput = {
      TableName: this.tableName,
      Item: item,
    };
    if (conditionalAttribute) {
      (input.ConditionExpression = "attribute_not_exists(#attr)"),
        (input.ExpressionAttributeNames = {
          "#attr": conditionalAttribute,
        });
    }
    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
    return this.ctx.dynamoClient.put(input);
  }

  public query(
    input: DynamoDB.DocumentClient.QueryInput,
  ): Promise<DynamoDB.DocumentClient.ScanOutput> {
    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");

    return this.ctx.dynamoClient.query(input);
  }

  public scan(
    input: DynamoDB.DocumentClient.ScanInput,
  ): Promise<DynamoDB.DocumentClient.ScanOutput> {
    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
    return this.ctx.dynamoClient.scan(input);
  }

  public async update(
    updates: Record<string, any>,
    hashKey: string,
    rangeKey: string | null = null,
  ): Promise<DynamoDB.DocumentClient.UpdateItemOutput> {
    let updateExpression = "SET ";
    const attributeNames: Record<string, string> = {};
    const attributeValues: Record<string, any> = {};
    const keys: Record<string, any> = {
      [this.hashKeyName]: hashKey,
    };
    if (this.rangeKeyName) {
      keys[this.rangeKeyName] = rangeKey;
    }
    let i = 0;
    for (const field in updates) {
      const nameAlias = `#n${i}`;
      const valueAlias = `:v${i}`;
      attributeNames[nameAlias] = field;
      attributeValues[valueAlias] = updates[field];
      if (i++ > 0) {
        updateExpression += ", ";
      }
      updateExpression += `${nameAlias} = ${valueAlias}`;
    }

    const input: DynamoDB.DocumentClient.UpdateItemInput = {
      TableName: this.tableName,
      Key: keys,
      UpdateExpression: updateExpression,
      ExpressionAttributeNames: attributeNames,
      ExpressionAttributeValues: attributeValues,
    };

    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
    return this.ctx.dynamoClient.update(input);
  }

  protected async _get<TT>(hashKey: string, rangeKey: string | null = null): Promise<TT> {
    const keys: Record<string, any> = {
      [this.hashKeyName]: hashKey,
    };
    if (this.rangeKeyName) {
      keys[this.rangeKeyName] = rangeKey;
    }

    const input: DynamoDB.DocumentClient.GetItemInput = {
      TableName: this.tableName,
      Key: keys,
    };

    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
    const output = await this.ctx.dynamoClient.get(input);
    const user: TT = output.Item as TT;

    return user;
  }

  public static newID(): string {
    return v4();
  }
}
