import { readFileSync } from "fs";
import path from "path";
import type { DocumentClient } from "aws-sdk/clients/dynamodb";

import { type ICard } from "@core/cards-sdk";
import { AWSUtils, type IContext } from "@core/common";

import { setupCtx } from "./dependencies";
import Fetch from "./fetch";
import { inputSchema } from "./schemas";
import type { Field } from "./types";

const main = async (): Promise<void> => {
  let InputJSON: Record<string, any>;
  try {
    InputJSON = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }
  const input = inputSchema.parse(InputJSON);
  const ctx = setupCtx(input);

  for await (const cardBatch of Fetch.cardsWithoutFieldInBatches(ctx, input.fieldName, 100)) {
    try {
      await setDefaultValueFor(cardBatch, ctx, {
        name: input.fieldName,
        defaultValue: input.defaultValue,
      });
    } catch (error) {
      ctx.logger.error("Failed to set default value for cards", { error });
    }
  }
};

const setDefaultValueFor = async (
  cardBatch: ICard[],
  ctx: IContext,
  field: Field,
): Promise<void> => {
  ctx.logger.info(`Setting default value for ${cardBatch.length} cards`);

  const db = AWSUtils.createDynamoDB(ctx);
  const items: DocumentClient.TransactWriteItem[] = cardBatch.map((card) => ({
    Put: {
      TableName: `Cards_${ctx.env.toLowerCase()}`,
      Item: {
        ...card,
        [field.name]: field.defaultValue,
      },
    },
  }));

  await db
    .transactWrite({
      TransactItems: items,
    })
    .promise();
};

void main();
