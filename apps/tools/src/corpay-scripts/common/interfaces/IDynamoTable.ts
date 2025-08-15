import type { DynamoDB } from "aws-sdk";

import type { IDynamoClient } from "./IDynamoClient";

export type IDynamoTable<T> = {
  get(id: string): Promise<T>;
  getDynamoClient(): IDynamoClient;
  getTableName(): string;
  query(input: DynamoDB.DocumentClient.QueryInput): Promise<DynamoDB.DocumentClient.ScanOutput>;
};
