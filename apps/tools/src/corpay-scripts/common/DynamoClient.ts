import { DynamoDB } from "aws-sdk";

import type { IDynamoClient } from "../common/interfaces/IDynamoClient";

export class DynamoClient implements IDynamoClient {
  private _client: DynamoDB.DocumentClient;

  constructor(region: string, endpoint: string) {
    this._client = new DynamoDB.DocumentClient({
      region,
      endpoint,
      retryDelayOptions: {
        base: 500,
      },
    });
  }

  public get client(): DynamoDB.DocumentClient {
    return this._client;
  }

  public delete(
    input: DynamoDB.DocumentClient.DeleteItemInput,
  ): Promise<DynamoDB.DocumentClient.DeleteItemOutput> {
    return new Promise<DynamoDB.DocumentClient.DeleteItemOutput>((resolve, reject) =>
      this._client.delete(input, (err, data) => (err ? reject(err) : resolve(data))),
    );
  }

  public get(
    input: DynamoDB.DocumentClient.GetItemInput,
  ): Promise<DynamoDB.DocumentClient.GetItemOutput> {
    return new Promise<DynamoDB.DocumentClient.GetItemOutput>((resolve, reject) =>
      this._client.get(input, (err, data) => (err ? reject(err) : resolve(data))),
    );
  }

  public put(
    input: DynamoDB.DocumentClient.PutItemInput,
  ): Promise<DynamoDB.DocumentClient.PutItemOutput> {
    return new Promise<DynamoDB.DocumentClient.PutItemOutput>((resolve, reject) =>
      this._client.put(input, (err, data) => (err ? reject(err) : resolve(data))),
    );
  }

  public query(
    input: DynamoDB.DocumentClient.QueryInput,
  ): Promise<DynamoDB.DocumentClient.QueryOutput> {
    return new Promise<DynamoDB.DocumentClient.QueryOutput>((resolve, reject) =>
      this._client.query(input, (err, data) => (err ? reject(err) : resolve(data))),
    );
  }

  public scan(
    input: DynamoDB.DocumentClient.ScanInput,
  ): Promise<DynamoDB.DocumentClient.ScanOutput> {
    return new Promise<DynamoDB.DocumentClient.ScanOutput>((resolve, reject) =>
      this._client.scan(input, (err, data) => (err ? reject(err) : resolve(data))),
    );
  }

  public update(
    input: DynamoDB.DocumentClient.UpdateItemInput,
  ): Promise<DynamoDB.DocumentClient.UpdateItemOutput> {
    return new Promise<DynamoDB.DocumentClient.UpdateItemOutput>((resolve, reject) =>
      this._client.update(input, (err, data) => (err ? reject(err) : resolve(data))),
    );
  }

  public transactWriteBatch(
    input: DynamoDB.DocumentClient.TransactWriteItemsInput,
  ): Promise<DynamoDB.DocumentClient.TransactWriteItemsOutput> {
    return new Promise<DynamoDB.DocumentClient.TransactWriteItemsOutput>((resolve, reject) =>
      this._client.transactWrite(input, (err, data) => (err ? reject(err) : resolve(data))),
    );
  }
}
