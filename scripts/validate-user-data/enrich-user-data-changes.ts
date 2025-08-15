import fs from "fs";
import * as inputPrompt from "@scripts/console";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils } from "@core/common";

import userData from "./user-data-changes.json";

const getEnv = async () => await inputPrompt.ask("Environment", "stage");

type IUser = {
  ID: string;
  orgID: string;
};

type IUserAddress = {
  address: string;
  address1: string;
  address2: string;
  city: string;
  country: string;
  phone: string;
  postalCode: string;
  state: string;
};

type ICardAddress = {
  mailAddress1: string;
  mailAddress2: string;
  mailAttentionTo: string;
  mailCity: string;
  mailCountry: string;
  mailMethod: string;
  mailName: string;
  mailState: string;
  mailZip: string;
};

const getBillingAddress = async (ctx, orgID, userID) => {
  fileLogger.logger(`Getting billing address for user ${userID} in org ${orgID} ...`);
  const request = Utils.getLambdaServiceRequest("cards", 3, 0, "GET", "/v3.0/billingaddress", ctx);
  request.queryParams = { orgid: orgID, userid: userID };
  request.headers = {
    "X-LogLevel": "verbose",
  };

  const res = await request.send();
  return res;
};

const isOutdatedBillingAddress = async ({
  user,
  cards,
}: {
  cards: Record<string, ICardAddress>;
  user: IUserAddress;
}) => {
  const billingAddress = user;
  let outdated = false;
  for await (const cardID of Object.keys(cards)) {
    const comdataMailingDetails = cards[cardID]!;

    const address1 = (billingAddress?.address || "").toUpperCase().trim();
    const address2 = (billingAddress?.address2 || "").toUpperCase().trim();
    const city = billingAddress?.city.toUpperCase().trim();
    const state = billingAddress?.state.toUpperCase().trim();
    const zip = billingAddress?.postalCode.toUpperCase().trim();

    const userAddress = `${address1}|${address2}|${city}|${state}|${zip}`;
    const cardAddress = `${comdataMailingDetails.mailAddress1}|${
      comdataMailingDetails.mailAddress2 || ""
    }|${comdataMailingDetails.mailCity}|${comdataMailingDetails.mailState}|${
      comdataMailingDetails.mailZip
    }`;

    if (userAddress !== cardAddress) {
      outdated = true;
      break;
    }
  }
  return outdated;
};

const run = async (ctx) => {
  fileLogger.logger("Starting validation of billing addresses...");

  const usersWithOldAddress: IUser[] = [];
  const userIDs = Object.keys(userData);
  console.log("userIDs", userIDs);

  let index = 0;
  const batchSize = 10;

  while (index < userIDs.length) {
    const batch = userIDs.slice(index, index + batchSize);
    const results = await Promise.all(
      batch.map(async (userID) => {
        const user = userData[userID].data as IUser;
        fileLogger.logger(`Getting billing address for user ${userID} ...`);
        try {
          const res = await getBillingAddress(ctx, user.orgID, user.ID);
          const isBillingAddressOutdated = await isOutdatedBillingAddress(res);
          return isBillingAddressOutdated ? user : null;
        } catch (err: any) {
          fileLogger.logger(`Error getting billing address for user ${userID}`, err);
          return null;
        }
      }),
    );
    usersWithOldAddress.push(...(results.filter((user) => user !== null) as IUser[]));

    index += batchSize;
    console.log(`Processed ${index}/${userIDs.length}`);
  }

  return usersWithOldAddress;
};

const go = async function () {
  await Utils.wait(100);
  const env: any = await getEnv();
  fileLogger.logger(env);

  process.env.TSID_ENVIRONMENT = env;
  const params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };
  const ctx = getCtxMock(true, params);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  process.env.DB_ENV = env;
  ctx.alias = "stable";

  try {
    const data = await run(ctx);

    fs.writeFile("users-with-old-address.json", JSON.stringify(data), "utf8", () =>
      console.log("users-with-old-address saved"),
    );
  } catch (e) {
    fileLogger.logger("Failed: ", e as string, true);
  }
};

void go();
