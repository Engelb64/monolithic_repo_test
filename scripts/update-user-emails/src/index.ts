import { readFileSync } from "fs";
import path from "path";
import * as inputPrompt from "@scripts/console";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

const usersTableName = "UsersMapping";

let input: Record<string, any>;
try {
  input = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
} catch (err) {
  console.error("Please provide input.json file with configuration.");
  throw err;
}

const getEnv = async () => await inputPrompt.ask("Environment", "stage");

type IUserWithDataExtended = {
  currentEmail: string;
  newEmail: string;
} & IUserWithData;

const spotnanaSync = async (ctx, orgID) => {
  fileLogger.logger(`Getting organization by ${orgID} ...`);
  const request1 = Utils.getLambdaServiceRequest(
    "organizations",
    3,
    0,
    "GET",
    "/v3.0/{organizationID}",
    ctx,
  );
  request1.queryParams = { orgid: orgID };
  request1.pathParams = { organizationID: orgID };
  request1.headers = {
    "X-LogLevel": "verbose",
  };

  const org = await request1.send();

  if (org?.partnerFields?.spotnana?.orgID) {
    fileLogger.logger(`Starting syncing Spotnana org ${orgID}`);
    const request2 = Utils.getLambdaServiceRequest("travel", 3, 0, "POST", "/v3.0/tmc/users", ctx);

    request2.queryParams = { orgid: orgID };
    request2.body = { orgID };
    request2.headers = {
      "X-LogLevel": "verbose",
    };

    await request2.send();
  } else {
    fileLogger.logger(`Organization ${orgID} is not Spotnana org`);
  }
};

const run = async (ctx) => {
  fileLogger.logger("Starting updating user emails...");

  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);
  ctx.params.LambdaServiceRequest = Services.LambdaServiceRequest;
  ctx.user.roles = [RoleCode.CR];

  let allMigrationUsers: IUserWithDataExtended[] = [];
  const notFoundUsers: string[] = [];
  const existingUsers: string[] = [];
  const syncedSpotnanaOrgIDs: string[] = [];
  for await (const item of input.users) {
    fileLogger.logger(`Getting user by ${item.currentEmail} ...`);

    const [user] = await dbClient.read<IUserWithData>(usersTableName, {
      indexName: "loginID-index",
      key: {
        loginID: item.currentEmail,
      },
    });

    if (!user) {
      fileLogger.logger(`User with email ${item.currentEmail} not found`);
      notFoundUsers.push(item.currentEmail);
      continue;
    }

    const [duplicatedUser] = await dbClient.read<IUserWithData>(usersTableName, {
      indexName: "loginID-index",
      key: {
        loginID: item.newEmail,
      },
    });

    if (duplicatedUser) {
      fileLogger.logger(`User with email ${item.newEmail} already exists ${duplicatedUser.ID}`);
      existingUsers.push(duplicatedUser.emailAddress);
      continue;
    }

    fileLogger.logger(`Got ${user?.ID} with email: ${user?.loginID}`);
    allMigrationUsers.push({
      ...user,
      ...item,
    } as IUserWithDataExtended);
  }

  for await (const user of allMigrationUsers) {
    const { orgID, ID, newEmail, currentEmail } = user;

    ctx.user.orgID = orgID;

    if (!syncedSpotnanaOrgIDs.includes(orgID)) {
      try {
        fileLogger.logger(`Checking Spotnana for org ${orgID}...`);
        await spotnanaSync(ctx, orgID);
        syncedSpotnanaOrgIDs.push(orgID);
      } catch (e) {
        fileLogger.logger(`Syncing Spotnana org has failed ${orgID}`, e as string, true);
        fileLogger.logger(`Migration Failed for user ${currentEmail} ID ${ID}`);
        allMigrationUsers = allMigrationUsers.filter((u) => u.ID !== ID);
        continue;
      }
    }

    fileLogger.logger(`Replacing email for user ${ID} email ${currentEmail}`);

    const request = Utils.getLambdaServiceRequest("users", 3, 0, "PUT", "/v3.0/{userID}", ctx);

    request.pathParams = { userID: ID };
    request.queryParams = { orgid: orgID };
    request.body = { emailAddress: newEmail };
    request.headers = {
      "X-LogLevel": "verbose",
    };
    try {
      await request.send();

      fileLogger.logger(`Thus user ${ID} was updated`);
    } catch (e) {
      fileLogger.logger(
        `Migration Failed for currentEmail ${currentEmail} ID ${ID}`,
        e as string,
        true,
      );
    }
  }

  await Utils.wait(100);

  return { allMigrationUsers, notFoundUsers, existingUsers };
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
  if (input.slot) {
    ctx.alias = input.slot;
  }

  try {
    const data = await run(ctx);
    fileLogger.logger(
      `====================================== Migration Completed ======================================
      Selected users were updated successfully: ${data.allMigrationUsers.length}
      ${data.allMigrationUsers.map((user) => `ID: ${user.ID} email: ${user.emailAddress}`).join("\n")}
      ==================================================================================================
      Not found users: ${data.notFoundUsers.length}
      ${data.notFoundUsers.join("\n")}
      ==================================================================================================
      Existing users were not updated: ${data.existingUsers.length}
      ${data.existingUsers.join("\n")}
      `,
    );
  } catch (e) {
    fileLogger.logger("Migration Failed: ", e as string, true);
  }
};

// eslint-disable-next-line @typescript-eslint/no-floating-promises
go();
