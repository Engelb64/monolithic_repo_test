import type { DynamoDB } from "aws-sdk";
import { DocumentClient } from "aws-sdk/lib/dynamodb/document_client";

import type { IDBEventItem } from "@core/dynamodb";

import { DynamoTable } from "./DynamoTable";
import type { IContext } from "./interfaces/IContext";

import QueryInput = DocumentClient.QueryInput;

export class EventStore extends DynamoTable<IDBEventItem> {
  public static readonly minDate: string = new Date(1970, 1, 1).toISOString();
  public static readonly maxDate: string = "9999-12-30T23:59:59.999Z";

  constructor(ctx: IContext) {
    super({ ctx, tableName: "EventStore", hashKeyName: "key", rangeKeyName: "timeStamp" });
  }

  static createEvent({
    entityType,
    eventType,
    orgID,
    entityID,
    data,
    timeStamp = new Date().toISOString(),
  }: {
    data: any;
    entityID: string;
    entityType: string;
    eventType: string;
    orgID: string;
    timeStamp?: string;
  }): IDBEventItem {
    const event = {
      data,
      entityType,
      eventType,
      key: orgID,
      timeStamp,
      entityIDTimeStamp: `${entityID}|${timeStamp}`,
      entityTypeTimeStamp: `${entityType}|${timeStamp}`,
    };

    event["entityIDTimeStamp"] = (entityID ? entityID + "|" : "") + timeStamp;

    return event;
  }

  public getEventsById(entityType: string, orgID: string, id: string): Promise<IDBEventItem[]> {
    return this.getEventsByIdSince(entityType, id, EventStore.minDate);
  }

  public async getEventsByIdSince(
    entityType: string,
    id: string,
    timeStamp: string,
  ): Promise<IDBEventItem[]> {
    const params: QueryInput = {
      TableName: this.tableName,
      IndexName: "entityType-entityIDTimeStamp-index",
      KeyConditionExpression:
        "entityType = :entityType and entityIDTimeStamp between :lBound and :uBound",
      ExpressionAttributeValues: {
        ":entityType": entityType,
        ":lBound": `${id}|${timeStamp}`,
        ":uBound": `${id}|${EventStore.maxDate}`,
      },
    };

    const output = await this.query(params);
    return (output.Items ?? []) as IDBEventItem[];
  }

  public async readEvents(handle: (event: IDBEventItem) => Promise<boolean>): Promise<void> {
    const input: DynamoDB.DocumentClient.ScanInput = {
      TableName: this.tableName,
    };

    let lastEvaluatedKey: DynamoDB.DocumentClient.Key | undefined;
    let totalItems = 0;
    do {
      let handledCount = 0;
      let notHandledCount = 0;
      let itemCount = 0;
      input.ExclusiveStartKey = lastEvaluatedKey;
      const output = await this.scan(input);
      console.log(JSON.stringify(output.LastEvaluatedKey));
      if (output.Items) {
        if (output.Count) itemCount = output.Count;
        for (const item of output.Items) {
          const handled = await handle(item as IDBEventItem);
          totalItems++;
          if (handled) {
            handledCount++;
          } else {
            notHandledCount++;
          }
        }
      }
      console.log(
        `Total Items Read: ${totalItems}, Items Read: ${itemCount}, Handled Count: ${handledCount}, Not Handled Count: ${notHandledCount}`,
      );
      lastEvaluatedKey = output.LastEvaluatedKey;
    } while (lastEvaluatedKey);
  }

  public async readEventsByEntityType(
    entityType: string,
    handle: (event: IDBEventItem) => Promise<boolean>,
  ): Promise<void> {
    const input: DynamoDB.DocumentClient.QueryInput = {
      TableName: this.tableName,
      IndexName: "entityType-entityIDTimeStamp-index",
      KeyConditionExpression: "entityType = :t",
      ExpressionAttributeValues: {
        ":t": entityType,
      },
    };

    let lastEvaluatedKey: DynamoDB.DocumentClient.Key | undefined;
    let totalItems = 0;
    do {
      let handledCount = 0;
      let notHandledCount = 0;
      let itemCount = 0;
      input.ExclusiveStartKey = lastEvaluatedKey;
      const output = await this.query(input);
      console.log(JSON.stringify(output.LastEvaluatedKey));
      if (output.Items) {
        if (output.Count) itemCount = output.Count;
        for (const item of output.Items) {
          const handled = await handle(item as IDBEventItem);
          totalItems++;
          if (handled) {
            handledCount++;
          } else {
            notHandledCount++;
          }
        }
      }
      console.log(
        `Total Items Read: ${totalItems}, Items Read: ${itemCount}, Handled Count: ${handledCount}, Not Handled Count: ${notHandledCount}`,
      );
      lastEvaluatedKey = output.LastEvaluatedKey;
    } while (lastEvaluatedKey);
  }
}
