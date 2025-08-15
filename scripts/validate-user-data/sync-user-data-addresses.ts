import fs from "fs";
import * as inputPrompt from "@scripts/console";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils } from "@core/common";

import input from "./users-with-old-address.json";

const usersWithOldAddress = input as IUser[];

type IUser = {
  ID: string;
  orgID: string;
};

const getEnv = async () => await inputPrompt.ask("Environment", "stage");

const syncBillingAddress = async (ctx, orgID, userID) => {
  fileLogger.logger(`Sync billing address for user ${userID} in org ${orgID} ...`);
  const request = Utils.getLambdaServiceRequest(
    "cards",
    3,
    0,
    "GET",
    "/v3.0/syncbillingaddress",
    ctx,
  );
  request.queryParams = { orgid: orgID, userid: userID };
  request.headers = {
    "X-LogLevel": "verbose",
  };

  const res = await request.send();
  return res;
};

const run = async (ctx) => {
  const output: {
    errors: string[];
    synced: string[];
  } = {
    synced: [],
    errors: [],
  };

  let index = 0;

  for await (const user of usersWithOldAddress) {
    try {
      const res = await syncBillingAddress(ctx, user.orgID, user.ID);
      fileLogger.logger(`Synced: response for user ${user.ID}`, JSON.stringify(res));
      output.synced.push(user.ID);
    } catch (err: any) {
      fileLogger.logger(`Error: syncing user ${user.ID}`, err);
      output.errors.push(user.ID);
    }
    index = index + 1;
    console.log(`Processed ${index}/${usersWithOldAddress.length}`);
  }

  return output;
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
    const output = await run(ctx);

    fs.writeFile("output.json", JSON.stringify(output), "utf8", () => console.log("output saved"));
  } catch (e) {
    fileLogger.logger("Sync Failed: ", e as string, true);
  }
};

void go();
