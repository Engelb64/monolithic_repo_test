import type { DynamoDB } from "aws-sdk";

export type IDynamoClient = {
  delete(
    input: DynamoDB.DocumentClient.DeleteItemInput,
  ): Promise<DynamoDB.DocumentClient.DeleteItemOutput>;

  get(input: DynamoDB.DocumentClient.GetItemInput): Promise<DynamoDB.DocumentClient.GetItemOutput>;

  put(input: DynamoDB.DocumentClient.PutItemInput): Promise<DynamoDB.DocumentClient.PutItemOutput>;

  query(input: DynamoDB.DocumentClient.QueryInput): Promise<DynamoDB.DocumentClient.QueryOutput>;

  scan(input: DynamoDB.DocumentClient.ScanInput): Promise<DynamoDB.DocumentClient.ScanOutput>;

  transactWriteBatch(
    input: DynamoDB.DocumentClient.TransactWriteItemsInput,
  ): Promise<DynamoDB.DocumentClient.TransactWriteItemsOutput>;

  update(
    input: DynamoDB.DocumentClient.UpdateItemInput,
  ): Promise<DynamoDB.DocumentClient.UpdateItemOutput>;
};
