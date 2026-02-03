import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { Organizations, TMCName, type IOrganization } from "@core/center-sdk";
import { RoleCode, Services, type IContext, type IUser, type IUserWithData } from "@core/common";
import type { SpotnanaIntegrationInfo } from "@core/common/src/interfaces/User";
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
  let migrationParams: { dryRun: boolean; env: string; userIds: string[] };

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

  for (const user of migrationParams.userIds) {
    fileLogger.logger(`Proceessing user with id ${user}`);
    const [dbUser] = await dbClient.read<IUserWithData>(usersTableName, {
      key: {
        key: user,
      },
    });
    if (!dbUser) {
      fileLogger.logger(`Cannot find user ${user}`);
      continue;
    }
    const externalID = dbUser?.integrationInfo?.spotnana?.externalID;
    fileLogger.logger(`Current external id for user ${user} = ${externalID}`);
    const spotnanaOrg = allSpotnanaOrgs.find((org) => org.ID === dbUser?.orgID);
    if (!spotnanaOrg) {
      fileLogger.logger(`Cannot find Spotnana org for orgID ${dbUser.orgID}`);
      continue;
    }
    const existingSpotnanaUsers = await fetchSpotnanaUsersByEmail(
      spotnanaOrg,
      dbUser.emailAddress,
      ctx,
    );

    fileLogger.logger(
      `Existing spotnana users for user id ${user}: ${JSON.stringify(
        existingSpotnanaUsers,
        null,
        4,
      )}`,
    );
    const currentActiveUserInSpotnana = existingSpotnanaUsers.find((u) => u?.isActive);

    if (currentActiveUserInSpotnana.id === externalID) {
      fileLogger.logger(`Skipping update for user = ${user} because user synced`);
    } else {
      const updatedUser: IUser = {
        ...dbUser,
        integrationInfo: {
          ...dbUser?.integrationInfo,
          spotnana: {
            ...(dbUser?.integrationInfo?.spotnana as unknown as SpotnanaIntegrationInfo),
            externalID: currentActiveUserInSpotnana.id,
          },
        },
      };
      fileLogger.logger(`Updated user: ${JSON.stringify(updatedUser, null, 4)}`);
      if (!migrationParams.dryRun) {
        await dbClient.write({ tableName: usersTableName, itemToPut: updatedUser });
      }
    }
  }
};

void main();
