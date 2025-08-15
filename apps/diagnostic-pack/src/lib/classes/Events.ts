import { DynamoDB } from "aws-sdk";

import type { ILogger } from "@core/logger";

import type { IDBEventItem } from "../../../../../packages/dynamodb/src";

type GetByUserIDInput = {
  data: Record<string, unknown>;
  orgID: string;
  userID: string;
  since?: number;
};

export type IEventsRequest = {
  getByUserID(input: GetByUserIDInput): Promise<Record<string, unknown>>;
};

export class Events implements IEventsRequest {
  readonly db: DynamoDB.DocumentClient;
  readonly env: string;
  readonly eventStoreName: string;
  readonly logger: ILogger;

  constructor(logger: ILogger, env?: string) {
    this.logger = logger;
    const dynamoDB = new DynamoDB({
      apiVersion: "2012-08-10",
      region: "us-west-2",
      httpOptions: { timeout: 3000 },
    });
    this.db = new DynamoDB.DocumentClient({ service: dynamoDB });
    this.env = env || process.env.TSID_ENVIRONMENT || "dev";
    this.eventStoreName = `EventStore_${this.env}`;
  }

  private async runQuery(params: DynamoDB.DocumentClient.QueryInput) {
    const data = await this.db.query(params).promise();

    return data?.Items;
  }

  private filterEvents(events: IDBEventItem[], userID: string): IDBEventItem[] {
    return events.filter((event) => {
      if (
        event.entityType?.toLowerCase() === "costcenter" &&
        event.eventType.toLowerCase() === "update"
      )
        return true;

      let eventUser: unknown;
      switch (event.entityType) {
        case "card":
          eventUser = event.data.cardholderID;
          break;
        case "costcenter":
          eventUser = event.data.userID;
          break;
        case "user":
          eventUser = event.data.ID;
          break;
        case "rule":
          if (
            event.data.type === "expenses.approval.setApprover.default" &&
            !event.data.isDeleted
          ) {
            const e = event.data.evaluation;
            const conditions = e?.conditions?.filter?.(
              (x) => x.property === "userID" && x.operator === "eq",
            );
            eventUser = conditions?.length && conditions[0].value;
          }
          break;
      }

      return eventUser === userID;
    });
  }

  async getByUserID({
    userID,
    orgID,
    data,
    since = Date.now() - 1000 * 60 * 60 * 24,
  }: GetByUserIDInput): Promise<Record<string, unknown>> {
    const entityTypes = ["user", "card", "costCenter", "rule"];
    const timeStamp = new Date(since).toISOString();

    const params = {
      TableName: this.eventStoreName,
      KeyConditionExpression: "#key = :key and #timeStamp > :time",
      FilterExpression: "contains (:entityTypes, #entityType)",
      ConsistentRead: true,
      ExpressionAttributeValues: { ":entityTypes": entityTypes, ":key": orgID, ":time": timeStamp },
      ExpressionAttributeNames: {
        "#entityType": "entityType",
        "#key": "key",
        "#timeStamp": "timeStamp",
      },
    };

    let events = (await this.runQuery(params)) as IDBEventItem[];

    if (events && events.length > 0) {
      events = this.filterEvents(events, userID);
      events = events.sort(
        (a, b) => new Date(b.timeStamp).getTime() - new Date(a.timeStamp).getTime(),
      );
    }

    data.events = events;
    return data;
  }
}
