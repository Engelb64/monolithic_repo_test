// FIXME: Linter issues exposed by refactoring this out of what was originally Mocks.ts. This whole file needs to be refactored and possibly even removed.
/* eslint-disable @typescript-eslint/no-unused-vars */

import { Request, type DynamoDB as AWSDynamoDB, type AWSError } from "aws-sdk";
import * as _ from "lodash";

import { Utils } from "@core/common";

import { KeyValueStore } from "./KeyValueStore";

const tables = {} as Record<string, Record<string, unknown>>;

function sortTableItems<T extends { timeStamp: string }>(items: T[]) {
  _.sortBy(items, [
    function (item: T) {
      return item.timeStamp;
    },
  ]);
}

function extractKeys(params: AWSDynamoDB.DocumentClient.QueryInput): any {
  if (params.KeyConditionExpression) {
    // find key and timeStamp
    const expressionAttributeValues = params.ExpressionAttributeValues!;
    const val = { key: expressionAttributeValues[":key"] } as Record<string, any>;
    if (expressionAttributeValues[":timeStamp"] !== undefined) {
      val["timeStamp"] = expressionAttributeValues[":timeStamp"];
    }
    return val;
  } else if (_.get(params, "Key")) {
    return { Key: _.get(params, "Key") };
  }
}

function getTable<T = any>(tableName: string): Record<string, T> {
  let table = tables[tableName];

  //We will auto-create tables for now.
  if (!table) {
    table = tables[tableName] = {};
  }

  return table as Record<string, T>;
}

/** @deprecated use dynamodb-local for testing with cid-dynamodb */
export class DynamoDB {
  constructor(private config: unknown) {}

  /*
    {
      "RequestItems": {
        "Notifications_event": [
          {
            "PutRequest": {
              "Item": {
                "key": "UnitTestOrg.spender",
                "timeStamp": "2017-01-27T19:16:59.801Z",
                "eventType": "UPSERT",
                "data": {
                  "ID": "2",
                  "isRead": false,
                  "recipientUserID": "spender",
                  "sentDateTime": "2017-01-27T19:16:59.799Z",
                  "subjectCode": "ALLOWANCE_APPROVED",
                  "meta": {
                  "userDisplayName": "Thomas Coinstopper (from Mock)",
                  "userIconURI": "https://media.licdn.com/mpr/mpr/shrinknp_400_400/p/4/000/16d/3e1/1180034.jpg",
                  "allowanceDescription": "Mock Allowance",
                  "allowanceID": "mock-id"
                  }
                }
              }

          }
        ]
      }
    }
  */
  batchWrite(params: any, done: any) {
    console.log("Batch writing stuff...");

    if (!params) return done(new Error("Missing params."));
    if (!params.RequestItems) return done(new Error("Missing params.RequestItems"));

    _.forEach(params.RequestItems, (requestItem, tableName) => {
      const table = getTable(tableName);
      Utils.dumpJSON(table);

      _.forEach(requestItem, (request) => {
        if (request.PutRequest) {
          console.log("Adding item to table " + tableName + "...");
          const item = request.PutRequest.Item;

          Utils.dumpJSON(item);

          if (undefined == table.objects[item.key]) table.objects[item.key] = [];

          table.objects[item.key].push(item);
          sortTableItems(table.objects[item.key]);
        }
      });
    });

    done();
  }

  getObject(params: any, done: any) {
    const table = getTable(params.TableName);

    if (table.objects[params.Key]) {
      return done(null, table.objects[params.Key]);
    }
    // return empty
    return done(null);
  }

  putObject(params: any, done: any) {
    const table = getTable(params.TableName);
    if (undefined == table.objects[params.Key]) {
      table.objects[params.Key] = [];
    }
    table.objects[params.Key].push(params.Item);
    sortTableItems(table.objects[params.Key]);

    return done();
  }

  update(params: any, done: any): void {
    const kvs: KeyValueStore = KeyValueStore.getInstance();
    const match = _.find(kvs.data[params.TableName], (item: any) => {
      let keyFieldsMatch = true;

      _.forEach(Object.keys(params.Key), (key) => {
        if (item[key] !== params.Key[key]) {
          keyFieldsMatch = false;
        }
      });

      return keyFieldsMatch;
    });
    if (!match) return done("Record not found.");
    const record = match.value;

    _.forEach(Object.keys(params.AttributeUpdates), (key) => {
      record[key] = params.AttributeUpdates[key].Value;
    });

    return done();
  }

  // @ts-expect-error TS2564
  DocumentClient: DocClient;
}

/** @deprecated Use dedicated cloud-libs version */
export class DocClient {
  // createSet(list: number[]|string[]|DocumentClient.binaryType[], options?: DocumentClient.CreateSetOptions): DocumentClient.DynamoDbSet;
  createSet(
    list: number[] | string[] | AWSDynamoDB.DocumentClient.binaryType[],
    options?: AWSDynamoDB.DocumentClient.CreateSetOptions,
  ): AWSDynamoDB.DocumentClient.DynamoDbSet {
    throw new Error("not implemented");
  }

  batchGet(
    params: AWSDynamoDB.DocumentClient.BatchGetItemInput,
    callback?: (err: AWSError, data: AWSDynamoDB.DocumentClient.BatchGetItemOutput) => void,
  ): any {
    throw new Error("not implemented");
  }

  /**
   * Deletes a single item in a table by primary key by delegating to AWS.DynamoDB.delete().
   */
  delete(
    params: AWSDynamoDB.DocumentClient.DeleteItemInput,
    callback?: (err: AWSError, data: AWSDynamoDB.DocumentClient.DeleteItemOutput) => void,
  ): any {
    throw new Error("not implemented");
  }

  /**
   * Returns a set of attributes for the item with the given primary key by delegating to AWS.DynamoDB.get().
   */
  get(
    params: AWSDynamoDB.DocumentClient.GetItemInput,
    callback?: (err: AWSError, data: AWSDynamoDB.DocumentClient.GetItemOutput) => void,
  ): any {
    throw new Error("not implemented");
  }

  /**
   * Creates a new item, or replaces an old item with a new item by delegating to AWS.DynamoDB.put().
   */
  put(
    params: AWSDynamoDB.DocumentClient.PutItemInput,
    callback?: (err: AWSError, data: AWSDynamoDB.DocumentClient.PutItemOutput) => void,
  ): any {
    throw new Error("not implemented");
  }

  /**
   * Returns one or more items and item attributes by accessing every item in a table or a secondary index.
   */
  scan(
    params: AWSDynamoDB.DocumentClient.ScanInput,
    callback?: (err: AWSError, data: AWSDynamoDB.DocumentClient.ScanOutput) => void,
  ): any {
    throw new Error("not implemented");
  }

  /**
   * Atomically retrieves multiple items from one or more tables (but not from indexes) in a single account and region.
   */
  transactGet(
    params: AWSDynamoDB.DocumentClient.TransactGetItemsInput,
    callback?: (err: AWSError, data: AWSDynamoDB.DocumentClient.TransactGetItemsOutput) => void,
  ): any {
    throw new Error("not implemented");
  }

  /**
   * Synchronous write operation that groups up to 10 action requests
   */
  transactWrite(
    params: AWSDynamoDB.DocumentClient.TransactWriteItemsInput,
    callback?: (err: AWSError, data: AWSDynamoDB.DocumentClient.TransactWriteItemsOutput) => void,
  ): any {
    throw new Error("not implemented");
  }

  /**
   * Directly access items from a table by primary key or a secondary index.
   */
  query(
    params: AWSDynamoDB.DocumentClient.QueryInput,
    done: (err: AWSError | null, data: AWSDynamoDB.DocumentClient.QueryOutput) => void,
  ): any {
    const table = getTable(params.TableName);

    const results = {
      Items: [] as any[],
    };

    const keys = extractKeys(params);
    if (table[keys.key]) {
      _.each(table[keys.key], function (item) {
        if (!keys.timeStamp || item.timeStamp === keys.timeStamp) {
          results.Items.push(item);
        }
      });
    }

    return done(null, results);
  }

  /**
   * Puts or deletes multiple items in one or more tables by delegating to AWS.DynamoDB.batchWriteItem().
   */
  batchWrite(
    params: AWSDynamoDB.DocumentClient.BatchWriteItemInput,
    done?: (err: AWSError, data: AWSDynamoDB.DocumentClient.BatchWriteItemOutput) => void,
  ): Request<AWSDynamoDB.DocumentClient.BatchWriteItemOutput, AWSError> {
    function handleWrite(
      table: Record<string, any[]>,
      request: AWSDynamoDB.DocumentClient.PutRequest | undefined,
    ) {
      const item = request?.Item;
      let items = table[item?.key];
      if (!items) {
        items = table[item?.key] = [];
      }
      items.push(item);
    }

    function handleDelete(
      table: Record<string, any>,
      request: AWSDynamoDB.DocumentClient.DeleteRequest,
    ) {
      const keys = request.Key;
      const items = table[keys.key];
      if (items) {
        _.remove(items, [
          function (value: { timeStamp: any }) {
            return keys.timeStamp ? value.timeStamp == keys.timeStamp : true;
          },
        ]);
      }
    }

    for (const tableName in params.RequestItems) {
      // eslint-disable-next-line no-prototype-builtins
      if (params.RequestItems.hasOwnProperty(tableName)) {
        const table = getTable(tableName);
        _.each(params.RequestItems[tableName], function (item) {
          if (item.DeleteRequest) {
            handleDelete(table, item.DeleteRequest);
          } else {
            handleWrite(table, item.PutRequest);
          }
        });
      }
    }

    return new Request<AWSDynamoDB.DocumentClient.BatchWriteItemOutput, AWSError>(
      null as any,
      null as any,
    );
  }

  /**
   * Edits an existing item's attributes, or adds a new item to the table if it does not already exist by delegating to AWS.DynamoDB.update().
   */
  update(
    params: AWSDynamoDB.DocumentClient.UpdateItemInput,
    done?: (err: AWSError, data?: AWSDynamoDB.DocumentClient.UpdateItemOutput) => void,
  ): Request<AWSDynamoDB.DocumentClient.UpdateItemOutput, AWSError> {
    /*
              TableName: CARD_FUNDING_TABLE,
              Key: { ["key"]: item.key },
              AttributeUpdates: {
                  "status": { Action: "PUT", Value: status }
              }
               */
    const kvs: KeyValueStore = KeyValueStore.getInstance();

    if (params.UpdateExpression) {
      kvs.updateItem2(params, done);

      return {
        promise: () => Promise.resolve(),
      } as unknown as Request<AWSDynamoDB.DocumentClient.UpdateItemOutput, AWSError>;
    }

    const match = _.find(kvs.data[params.TableName], (item: any) => {
      let keyFieldsMatch = true;

      _.forEach(Object.keys(params.Key), (key) => {
        if (item[key] !== params.Key[key]) {
          keyFieldsMatch = false;
        }
      });

      return keyFieldsMatch;
    });
    if (!match) {
      return {
        promise: () => Promise.resolve(),
      } as unknown as Request<AWSDynamoDB.DocumentClient.UpdateItemOutput, AWSError>;
    }
    const record = match.value;

    _.forEach(Object.keys(params.AttributeUpdates as Record<string, any>), (key) => {
      const attributeUpdates = params.AttributeUpdates!;
      // @ts-expect-error TS2532
      record[key] = attributeUpdates[key].Value;
    });

    return {
      promise: () => Promise.resolve(),
    } as unknown as Request<AWSDynamoDB.DocumentClient.UpdateItemOutput, AWSError>;
  }
}
