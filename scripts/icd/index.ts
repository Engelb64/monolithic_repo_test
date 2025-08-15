import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { CardStatus, type ICardEntry, type IComdataCustomerID } from "@core/cards-sdk";
import {
  RoleCode,
  Utils,
  type IAddress,
  type IContext,
  type IUser,
  type IUserWithData,
} from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { ComdataProxyClient, type IProcessorProxyClient } from "@core/processor-client";

const usersTableName = "UsersMapping";

let orgID: string;
let ctx: IContext;

const getComdataInstance = (options: IComdataCustomerID): IProcessorProxyClient => {
  return new ComdataProxyClient(options, {
    // This script (for now) does not need to be aware of the release-new-locking-mechanism feature flag
    useNewLockingMechanism: false,
  });
};

const getCanonicalAddress = (input: any): IAddress => {
  // If an address field is not available we want to pass an empty string
  let address1 = " ";
  let address2 = " ";
  const address3 = " ";

  if (input.address || input.address1) {
    address1 = input.address || input.address1;
  }
  if (input.address2) {
    address2 = input?.address2;
  }

  // reconcile various formats with that we expect
  // address || address1 can arrive as "first line"
  // as well address2 can arrive as "second line"
  // we need to convert to address1 and/or address2.
  const canonical: IAddress = {
    address1,
    address2,
    address3,
    city: input.city,
    state: input.state,
    country: input.country,
    postalCode: input.postalCode,
  };

  return canonical;
};

const isCardInTerminalState = (status: CardStatus): boolean => {
  return [
    CardStatus.FraudBlocked, // these can be resurrected by Comdata but we can't update them in this state
    CardStatus.Stolen,
    CardStatus.Closed,
    CardStatus.StolenCardNotCaptured,
  ].includes(status);
};

const getUsers = async () => {
  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);

  fileLogger.logger("Getting users...");
  const allUsers = await dbClient.read<IUserWithData>(usersTableName, {
    indexName: "orgID-index",
    key: { orgID },
  });
  fileLogger.logger(`Got ${allUsers.length} users in org: ${orgID}`);
  return allUsers;
};

const getAllCardsForUser = async (cardholderID: string) => {
  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);
  fileLogger.logger("Getting cards...");
  try {
    return await dbClient.read<ICardEntry>("Cards", {
      indexName: "cardholderID-index",
      key: {
        cardholderID,
      },
    });
  } catch (err) {
    ctx.logger.error(`Failed to retrieve all cards for ${cardholderID}`, { error: err });
  }
};

const main = async () => {
  let migrationParams: { dryRun: boolean; env: string; userIds: string[]; orgID?: string };
  try {
    migrationParams = JSON.parse(
      readFileSync(path.resolve(__dirname, "../input/input.json"), "utf8"),
    );
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }

  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(migrationParams.env);

  orgID = migrationParams.orgID || "";

  ctx = getCtxMock(true);
  const { dryRun, env: paramEnv, userIds = [] } = migrationParams;
  ctx.env = paramEnv;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  process.env.DB_ENV = paramEnv;

  let allUsers = await getUsers();

  if (userIds.length) {
    allUsers = allUsers.filter((item) => userIds.includes(item.ID));
  }

  ctx.user.orgID = orgID;

  for (const user of allUsers) {
    if (!user.billingAddress) continue;
    const billingAddress: IAddress = getCanonicalAddress(user.billingAddress);
    ctx.logger.info("updated Billing address", { billingAddress });
    const cards = await getAllCardsForUser(user.ID);
    const activeCards = cards?.filter((card) => !isCardInTerminalState(card.statusCode)) ?? [];

    if (!activeCards.length || dryRun) continue;

    for (const card of activeCards) {
      try {
        fileLogger.logger(`Updating card profile for ${card.cardReferenceID}`);
        const client = getComdataInstance(card.comdataID!);
        fileLogger.logger(JSON.stringify(billingAddress));
        await client.updateCardProfile(ctx, {
          referenceID: card.cardReferenceID,
          cardFormat: card.cardFormat,
          stakeholderID: null,
          profile: {
            billingAddress,
            firstName: user.firstName,
            lastName: user.lastName,
          } as unknown as IUser,
        });
        await Utils.wait(500);
      } catch (err) {
        fileLogger.logger(
          `Failed to update card profile ${card.cardReferenceID} ${JSON.stringify(err, null, 4)}`,
        );
      }
    }
  }
};

void main();
