import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";
import * as _ from "lodash";

import { CardStatus, type ICardEntry } from "@core/cards-sdk";
import { RoleCode, type IContext, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

const usersTableName = "UsersMapping";
const INPUT_FILE = path.resolve("input", "input.json");

let orgIDs: string[];
let ctx: IContext;

const isCardInTerminalState = (status: CardStatus): boolean => {
  return [
    CardStatus.FraudBlocked,
    CardStatus.Stolen,
    CardStatus.Closed,
    CardStatus.StolenCardNotCaptured,
  ].includes(status);
};

const getUsers = async (orgID: string, dbClient: DynamoDBClient) => {
  dbClient.setCtx(ctx);

  fileLogger.logger("Getting users...");
  try {
    const allUsers = await dbClient.read<IUserWithData>(usersTableName, {
      indexName: "orgID-index",
      key: { orgID },
    });
    fileLogger.logger(`Got ${allUsers.length} users in org: ${orgID}`);
    return allUsers;
  } catch {
    fileLogger.logger(`Failed to retrieve all users for ${orgID}`);
    return [];
  }
};

const getAllCardsForUser = async (cardholderID: string, dbClient: DynamoDBClient) => {
  dbClient.setCtx(ctx);
  fileLogger.logger("Getting cards...");
  try {
    return await dbClient.read<ICardEntry>("Cards", {
      indexName: "cardholderID-index",
      key: {
        cardholderID,
      },
    });
  } catch {
    fileLogger.logger(`Failed to retrieve all cards for ${cardholderID}`);
    return [];
  }
};

const getUpdatedArrayIfChanged = (existingArray: string[], newArray: string[]): string[] | null => {
  if (_.isEqual(_.sortBy(existingArray), _.sortBy(newArray))) {
    return null;
  }

  return _.union(existingArray, newArray);
};

const isValidArr = (cardsArr: string[], cardsList: ICardEntry[], userID: string): boolean => {
  const validCards = cardsList.filter(
    (card) => !isCardInTerminalState(card.statusCode) && cardsArr.includes(card.ID),
  );

  if (validCards.length !== 1) {
    fileLogger.logger(
      `⚠️ Warning: Expected exactly 1 valid card, but found ${validCards.length}. Skipping update for user ${userID}.`,
    );
    return false;
  }

  return true;
};

const updateUserCards = async (
  user: IUserWithData,
  cardIds: string[],
  dbClient: DynamoDBClient,
): Promise<void> => {
  try {
    dbClient.setCtx(ctx);
    fileLogger.logger(`🔄 Updating cards array for user ${user.ID}.`);

    user.cards = cardIds;

    if (user?.cardOrdering?.status === "pending") {
      user.cardOrdering.status = "complete";
    }

    await dbClient.write({ tableName: usersTableName, itemToPut: user });

    fileLogger.logger(`✅ Successfully updated cards array for user ${user.ID}`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    fileLogger.logger(`❌ Failed to update cards array for user ${user.ID}: ${errorMessage}`);
    throw new Error(`Error updating user ${user.ID}: ${errorMessage}`);
  }
};

const main = async () => {
  let migrationParams: {
    dryRun: boolean;
    env: string;
    orgIDs: string[];
  };

  try {
    migrationParams = JSON.parse(readFileSync(INPUT_FILE, "utf8"));
  } catch (error) {
    console.error("❌ Error: Please provide a valid input.json file in the input directory.");
    throw error;
  }
  const dbClient = new DynamoDBClient();
  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(migrationParams.env);

  orgIDs = migrationParams.orgIDs || [];

  ctx = getCtxMock(true);
  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  process.env.DB_ENV = migrationParams.env;

  for (const orgID of orgIDs) {
    ctx.user.orgID = orgID;

    const allUsers = await getUsers(orgID, dbClient);

    for (const user of allUsers) {
      const cards = await getAllCardsForUser(user.ID, dbClient);
      const activeCards = cards?.filter((card) => !isCardInTerminalState(card.statusCode)) ?? [];
      const activeCardIds = activeCards.map((card) => card.ID);
      const updatedArrayOfCards = getUpdatedArrayIfChanged(user.cards as string[], activeCardIds);

      if (!updatedArrayOfCards || migrationParams.dryRun) continue;

      if (!isValidArr(updatedArrayOfCards, cards, user.ID)) {
        continue;
      }

      await updateUserCards(user, updatedArrayOfCards, dbClient);
    }
  }
};

void main();
