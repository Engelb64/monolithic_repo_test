import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { Organizations, TMCName, type IOrganization } from "@core/center-sdk";
import { RoleCode, Services, Utils, type IContext, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { BaseTMC } from "@core/tmcs";

const usersTableName = "UsersMapping";
const dbClient = new DynamoDBClient();

const getAllSpotnanaOrgs = async (ctx: IContext): Promise<IOrganization[]> => {
  const organizations = await Organizations.getOrganizationsPrivate(ctx);
  return organizations.filter(
    (item) => (item as IOrganization)?.partnerFields?.spotnana?.orgID,
  ) as IOrganization[];
};

const fetchSpotnanaUsersByEmail = async (org: IOrganization, email: string, ctx: IContext) => {
  const tmcClient = BaseTMC.createTMCClient(ctx, TMCName.spotnana, org);
  const spotnanaOrgID = org?.partnerFields?.spotnana?.orgID;
  const url = `v2/users?companyId=${spotnanaOrgID}&email=${email}&includeInactive=true`;
  const rest = await tmcClient.callAPI("GET", url, {});
  return rest.elements || [];
};

const main = async function () {
  const filePath = path.resolve("input", "input.json");
  let migrationParams: { dryRun: boolean; env: string; orgIDs: string[] };

  try {
    migrationParams = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("Please provide input/input.json file with configuration.");
    throw err;
  }
  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(migrationParams.env);

  process.env.TSID_ENVIRONMENT = migrationParams.env;
  process.env.DB_ENV = migrationParams.env;

  const ctx = getCtxMock(true);
  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  ctx.params.LambdaServiceRequest = Services.LambdaServiceRequest;
  dbClient.setCtx(ctx);

  const allSpotnanaOrgs = await getAllSpotnanaOrgs(ctx);

  for (const orgID of migrationParams.orgIDs) {
    fileLogger.logger(`Proceessing org with id ${orgID}`);
    const spotnanaOrg = allSpotnanaOrgs.find((org) => org.ID === orgID);
    if (!spotnanaOrg) {
      fileLogger.logger(`Cannot find Spotnana org for orgID ${orgID}`);
      continue;
    }

    const allUsers = await dbClient.read<IUserWithData>(usersTableName, {
      indexName: "orgID-index",
      key: { orgID },
    });

    for (const user of allUsers) {
      // skipping center admin
      if (user.emailAddress === `otp+${orgID}@getcenter.com`) continue;

      const existingSpotnanaUsers = await fetchSpotnanaUsersByEmail(
        spotnanaOrg,
        user.emailAddress,
        ctx,
      );

      const externalID = user?.integrationInfo?.spotnana?.externalID;
      const activeSpotnanaUser = existingSpotnanaUsers.find((item) => item.isActive);

      if (!activeSpotnanaUser) {
        fileLogger.logger(`No active user in spotnana for ${user.ID}, need to run spotnana sync`);

        // Clean old integration info, after sync we will set new integrationInfo value
        fileLogger.logger(`Current user ${JSON.stringify(user, null, 4)}`);
        delete user.integrationInfo;
        if (migrationParams.dryRun) {
          fileLogger.logger("Skipping update for dryRun");
        } else {
          await dbClient.write({ tableName: usersTableName, itemToPut: user });
          fileLogger.logger(`Updated user ${JSON.stringify(user, null, 4)}`);
        }
        continue;
      } else if (externalID === activeSpotnanaUser.id) {
        fileLogger.logger(
          `User ${user.ID} with email ${user.emailAddress} is correct, no need for update`,
        );
      } else {
        fileLogger.logger(
          `Need to change externalID ${externalID} to ${activeSpotnanaUser} for user with id = ${user.ID}`,
        );
      }
    }
    if (!migrationParams.dryRun) {
      const request = Utils.getLambdaServiceRequest("travel", 3, 0, "POST", "/v3.0/tmc/users", ctx);

      request.queryParams = { orgid: orgID };
      request.body = { orgID };

      await request.send();
    }
  }
};

void main();
