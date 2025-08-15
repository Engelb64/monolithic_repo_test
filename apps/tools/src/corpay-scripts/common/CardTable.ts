import type { DynamoDB } from "aws-sdk";
import { v4 } from "uuid";

import type { ICardEntry } from "@core/cards-sdk";

import { DynamoTable } from "./DynamoTable";
import { EventStore } from "./EventStore";
import type { IContext } from "./interfaces/IContext";

export class CardTable extends DynamoTable<ICardEntry> {
  private eventStoreTableName: string;

  constructor(ctx: IContext) {
    super({ ctx, tableName: "Cards", hashKeyName: "cardReferenceID" });
    this.eventStoreTableName = DynamoTable.getTableName("EventStore", ctx);
  }

  static newID(): string {
    return v4();
  }

  public async addCard(cardEntry: ICardEntry): Promise<void> {
    const addCardEvent = EventStore.createEvent({
      entityType: "card",
      eventType: "addCard",
      orgID: cardEntry.orgID,
      entityID: cardEntry.cardReferenceID,
      data: cardEntry,
    });

    const input: DynamoDB.DocumentClient.TransactWriteItemsInput = {
      TransactItems: [
        {
          Put: {
            TableName: this.tableName,
            Item: cardEntry,
            ConditionExpression: "attribute_not_exists(cardReferenceID)",
          },
        },
        {
          Put: {
            TableName: this.eventStoreTableName,
            Item: addCardEvent,
          },
        },
      ],
    };

    await this.ctx.dynamoClient?.transactWriteBatch(input);
  }

  public async getCardByID(id: string): Promise<ICardEntry | null> {
    const input: DynamoDB.DocumentClient.QueryInput = {
      TableName: this.tableName,
      IndexName: "ID-index",
      KeyConditionExpression: "#id = :id",
      ExpressionAttributeNames: {
        "#id": "ID",
      },
      ExpressionAttributeValues: {
        ":id": id,
      },
    };
    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
    const output: DynamoDB.DocumentClient.QueryOutput = await this.ctx.dynamoClient.query(input);
    const cards: ICardEntry[] = output.Items as ICardEntry[];
    if (cards.length > 0 && cards[0]) {
      return cards[0];
    }

    return null;
  }

  public async getCard(cardReferenceID: string): Promise<ICardEntry> {
    const input: DynamoDB.DocumentClient.GetItemInput = {
      TableName: this.tableName,
      Key: { cardReferenceID },
    };
    if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
    const output: DynamoDB.DocumentClient.GetItemOutput = await this.ctx.dynamoClient.get(input);
    const card: ICardEntry = output.Item as ICardEntry;
    return card;
  }

  public async getCardsByProgramInstanceID(
    orgID: string,
    programInstanceID: string,
  ): Promise<ICardEntry[]> {
    const input: DynamoDB.DocumentClient.QueryInput = {
      TableName: this.tableName,
      IndexName: "cardProgramInstanceID-index",
      KeyConditionExpression: "cardProgramInstanceID = :id",
      ExpressionAttributeValues: {
        ":id": programInstanceID,
      },
    };

    let lastEvaluatedKey: DynamoDB.DocumentClient.Key | undefined;

    const cards: ICardEntry[] = [];

    do {
      input.ExclusiveStartKey = lastEvaluatedKey;

      if (!this.ctx.dynamoClient) throw new Error("Missing dynamoClient");
      const output = await this.ctx.dynamoClient.query(input);
      output.Items?.forEach((c) => {
        if (c.orgID == orgID) {
          cards.push(c as ICardEntry);
        } else {
          console.error(
            `Found card with cardProgramInstance "${c.cardProgramInstanceID}" but is in org "${c.orgID}", not "${orgID}"`,
          );
        }
      });

      lastEvaluatedKey = output.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    return cards;
  }
}
