import { readFileSync } from "fs";
import path from "path";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  BatchGetCommand,
  BatchWriteCommand,
  DynamoDBDocumentClient,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";
import type { ScanCommandOutput } from "@aws-sdk/lib-dynamodb/dist-types/commands/ScanCommand";
import * as fileLogger from "@scripts/file-logger";

import type { ICardEntry } from "@core/cards-sdk";

import { CardholderInfoSchema, ScriptInputSchema } from "./schemas";
import type { CardInfo, ScriptInput } from "./types";

const getCardsTableName = (env: string) => `Cards_${env}`;
const getUsersTableName = (env: string) => `UsersMapping_${env}`;

const dynamoClient = new DynamoDBClient({ region: process.env.AWS_REGION });
const docClient = DynamoDBDocumentClient.from(dynamoClient);

const BATCH_GET_SIZE = 100;
const BATCH_WRITE_SIZE = 25;

const fetchCardholders = async function* (scriptInput: ScriptInput, cardBatch: CardInfo[]) {
  const cardholderIDs = [...new Set(cardBatch.map((card) => card.cardholderID))];
  const tableName = getUsersTableName(scriptInput.env);

  for (let i = 0; i < cardholderIDs.length; i += BATCH_GET_SIZE) {
    let keys: Record<string, string>[] = cardholderIDs
      .slice(i, i + BATCH_GET_SIZE)
      .map((cardholderID) => ({
        key: cardholderID,
      }));

    do {
      const results = await docClient.send(
        new BatchGetCommand({
          RequestItems: {
            [tableName]: {
              Keys: keys,
              ProjectionExpression: "#ID, defaultCostCenterID",
              ExpressionAttributeNames: {
                "#ID": "key",
              },
            },
          },
        }),
      );

      yield results.Responses?.[tableName]?.map((item) => CardholderInfoSchema.parse(item)) ?? [];

      keys = results.UnprocessedKeys?.[tableName]?.Keys ?? [];
    } while (keys.length > 0);
  }
};

const updateCards = async (scriptInput: ScriptInput, cardBatch: ICardEntry[]) => {
  const cardsByCardholderID = cardBatch.reduce((acc, card) => {
    const cards = acc.get(card.cardholderID) ?? [];

    cards.push(card);
    acc.set(card.cardholderID, cards);

    return acc;
  }, new Map<string, ICardEntry[]>());

  for await (const cardholderBatch of fetchCardholders(scriptInput, cardBatch)) {
    fileLogger.logger(`Got ${cardholderBatch.length} cardholders for card updates`);

    const updateData = cardholderBatch.flatMap((cardholder) =>
      (cardsByCardholderID.get(cardholder.key) ?? []).map((card) => ({
        PutRequest: {
          Item: {
            ...card,
            defaultCostCenterID: cardholder.defaultCostCenterID,
          },
        },
      })),
    );

    fileLogger.logger(`Got ${updateData.length} cards to update after matching with cardholders`);

    for (let i = 0; i < updateData.length; i += BATCH_WRITE_SIZE) {
      const batch = updateData.slice(i, i + BATCH_WRITE_SIZE);

      if (scriptInput.dryRun) {
        fileLogger.logger(`Dry run: Skipping batch update of ${batch.length} cards`);

        continue;
      }

      await docClient.send(
        new BatchWriteCommand({
          RequestItems: {
            [getCardsTableName(scriptInput.env)]: batch,
          },
        }),
      );

      fileLogger.logger(`Batch of ${batch.length} cards updated.`);
    }
  }
};

const fetchCardsToUpdate = async function* (scriptInput: ScriptInput) {
  let lastEvaluatedKey: ScanCommandOutput["LastEvaluatedKey"];

  do {
    const results = await docClient.send(
      new ScanCommand({
        TableName: getCardsTableName(scriptInput.env),
        FilterExpression:
          "attribute_not_exists(defaultCostCenterID) AND attribute_exists(cardholderID)",
        ExclusiveStartKey: lastEvaluatedKey,
      }),
    );

    yield results.Items?.map((item) => item as ICardEntry) ?? [];

    lastEvaluatedKey = results.LastEvaluatedKey;
  } while (lastEvaluatedKey);
};

const updateCardsWithCostCenter = async (scriptInput: ScriptInput) => {
  for await (const cards of fetchCardsToUpdate(scriptInput)) {
    fileLogger.logger(`Got ${cards.length} cards to update`);

    await updateCards(scriptInput, cards);
  }
};

const main = async () => {
  let scriptInputJSON: unknown;
  try {
    scriptInputJSON = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }

  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  try {
    const scriptInput = ScriptInputSchema.parse(scriptInputJSON);

    await updateCardsWithCostCenter(scriptInput);

    fileLogger.logger(`Input: ${JSON.stringify(scriptInput)}`);
  } catch (error) {
    const err = error as Error;
    fileLogger.logger(`Error in main: ${err.message}`);
  }
};

void main();
