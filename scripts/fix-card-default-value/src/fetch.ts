import type { DocumentClient } from "aws-sdk/clients/dynamodb";

import type { ICard } from "@core/cards-sdk";
import { AWSUtils, type IContext } from "@core/common";

const cardsWithoutField = async function* (
  ctx: IContext,
  fieldName: string,
): AsyncGenerator<ICard, void> {
  const db = AWSUtils.createDynamoDB(ctx);
  const params: DocumentClient.ScanInput = {
    TableName: `Cards_${ctx.env.toLowerCase()}`,
    FilterExpression: `attribute_not_exists(${fieldName})`,
  };

  let lastEvaluatedKey: DocumentClient.Key | undefined;

  do {
    if (lastEvaluatedKey) {
      params.ExclusiveStartKey = lastEvaluatedKey;
    }

    const { Items: cards, LastEvaluatedKey } = await db.scan(params).promise();

    lastEvaluatedKey = LastEvaluatedKey;

    const safeCards = cards ?? [];

    ctx.logger.info(`Fetched ${safeCards.length} cards with empty '${fieldName}'`);

    for (const card of safeCards) {
      yield card as ICard;
    }
  } while (lastEvaluatedKey);
};

const cardsWithoutFieldInBatches = async function* (
  ctx: IContext,
  fieldName: string,
  batchSize: number,
): AsyncGenerator<ICard[], void> {
  let batch: ICard[] = [];

  ctx.logger.info(`Fetching cards with empty '${fieldName}'`);

  for await (const card of cardsWithoutField(ctx, fieldName)) {
    batch.push(card);

    if (batch.length === batchSize) {
      yield batch;

      batch = [];
    }
  }

  if (batch.length) {
    yield batch;
  }

  ctx.logger.info(`Finished fetching cards with empty '${fieldName}'`);
};

export default { cardsWithoutFieldInBatches };
