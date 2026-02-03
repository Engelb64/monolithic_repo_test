import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { Organizations, TMCName, type IOrganization } from "@core/center-sdk";
import { RoleCode, Services, Utils, type IContext, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { BaseTMC } from "@core/tmcs";

const USERS_TABLE = "UsersMapping";
const dbClient = new DynamoDBClient();
const INPUT_FILE = path.resolve("input", "input.json");

const fetchOrganizations = async (ctx: IContext): Promise<IOrganization[]> => {
  return (await Organizations.getOrganizationsPrivate(ctx)) as IOrganization[];
};

const fetchSpotnanaUsersByEmail = async (org: IOrganization, email: string, ctx: IContext) => {
  const tmcClient = BaseTMC.createTMCClient(ctx, TMCName.spotnana, org);
  const spotnanaOrgID = org?.partnerFields?.spotnana?.orgID;

  if (!spotnanaOrgID) {
    throw new Error(`❌ Missing Spotnana org ID for organization ${org.ID}. Cannot fetch users.`);
  }

  const url = `v2/users?companyId=${spotnanaOrgID}&email=${email}&includeInactive=true`;

  try {
    const response = await tmcClient.callAPI("GET", url, {});
    return response.elements || [];
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    ctx.logger.error(
      `❌ Failed to fetch users from Spotnana for org ${org.ID} with email ${email}:`,
      error,
    );
    throw new Error(`Error fetching users from Spotnana: ${errorMessage}`);
  }
};

const updateIntegrationInfo = async (
  user: IUserWithData,
  spotnanaUserID: string,
): Promise<void> => {
  try {
    fileLogger.logger(
      `🔄 Updating integration info for user ${user.ID}. Setting Spotnana externalID: ${spotnanaUserID}`,
    );

    user.integrationInfo ??= {};

    // @ts-expect-error TS2741
    user.integrationInfo.spotnana ??= { externalID: "" }; // FIXME: add persona type
    // @ts-expect-error TS2741
    user.integrationInfo.spotnana.externalID = spotnanaUserID;

    await dbClient.write({ tableName: USERS_TABLE, itemToPut: user });

    fileLogger.logger(`✅ Successfully updated integration info for user ${user.ID}`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    fileLogger.logger(`❌ Failed to update integration info for user ${user.ID}: ${errorMessage}`);
    throw new Error(`Error updating user ${user.ID}: ${errorMessage}`);
  }
};

const main = async function () {
  let migrationParams: {
    dryRun: boolean;
    env: string;
    multientityOrgId: string;
    targetOrgId: string;
  };

  try {
    migrationParams = JSON.parse(readFileSync(INPUT_FILE, "utf8"));
  } catch (error) {
    console.error("❌ Error: Please provide a valid input.json file in the input directory.");
    throw error;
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

  try {
    const organizations = await fetchOrganizations(ctx);
    const targetOrg = organizations.find((org) => org.ID === migrationParams.targetOrgId);
    const multientityOrg = organizations.find((org) => org.ID === migrationParams.multientityOrgId);

    if (!targetOrg?.partnerFields?.spotnana?.orgID) {
      const errMessage = `❌ Cannot find Spotnana org for orgID ${migrationParams.targetOrgId}`;
      fileLogger.logger(errMessage);
      throw errMessage;
    }

    const isMultientityOrgSpotnanaSynced = !!multientityOrg?.partnerFields?.spotnana?.orgID;

    const targetOrgUsers = await dbClient.read<IUserWithData>(USERS_TABLE, {
      indexName: "orgID-index",
      key: { orgID: targetOrg.ID },
    });

    const multientityOrgUsers = isMultientityOrgSpotnanaSynced
      ? await dbClient.read<IUserWithData>(USERS_TABLE, {
          indexName: "orgID-index",
          key: { orgID: multientityOrg.ID },
        })
      : [];

    for (const user of targetOrgUsers) {
      if (user.emailAddress === `otp+${targetOrg.ID}@getcenter.com`) continue;

      const existingSpotnanaUsers = await fetchSpotnanaUsersByEmail(
        targetOrg,
        user.emailAddress,
        ctx,
      );
      let isUserInMultientityOrg = false;

      if (isMultientityOrgSpotnanaSynced) {
        const matchingUser = multientityOrgUsers.find((u) => u.loginID === user.loginID);
        if (matchingUser) {
          const spotnanaUsersInMultientity = await fetchSpotnanaUsersByEmail(
            multientityOrg,
            user.emailAddress,
            ctx,
          );
          if (spotnanaUsersInMultientity.some((u) => u.isActive)) {
            isUserInMultientityOrg = true;
          }
        }
      }

      const externalID = user?.integrationInfo?.spotnana?.externalID;
      const activeSpotnanaUser = existingSpotnanaUsers.find((u) => u.isActive);

      if (!externalID && activeSpotnanaUser && !isUserInMultientityOrg) {
        fileLogger.logger(
          `✅ Update required: User ${user.loginID} needs external ID from Spotnana ${activeSpotnanaUser.id}`,
        );
        if (migrationParams.dryRun) {
          user.integrationInfo ??= {};
          // @ts-expect-error TS2741
          user.integrationInfo.spotnana ??= { externalID: "" }; // FIXME: add persona type
          // @ts-expect-error TS2741
          user.integrationInfo.spotnana.externalID = activeSpotnanaUser.id;
          fileLogger.logger(JSON.stringify(user, null, 4));
        } else {
          await updateIntegrationInfo(user, activeSpotnanaUser.id);
        }
      } else if (externalID && !activeSpotnanaUser) {
        fileLogger.logger(
          `⚠️ Warning: User ${user.ID} has an external ID that does not exist in Spotnana.`,
        );
      } else if (externalID) {
        fileLogger.logger(`✅ User ${user.ID} has a correctly assigned external ID.`);
      } else if (isUserInMultientityOrg) {
        fileLogger.logger(
          `⚠️ Manual Fix Needed: User ${user.loginID} exists in Spotnana under the multientity org.`,
        );
      } else {
        fileLogger.logger(`ℹ️ No changes required for user ${user.ID}.`);
      }
    }

    if (!migrationParams.dryRun) {
      const request = Utils.getLambdaServiceRequest("travel", 3, 0, "POST", "/v3.0/tmc/users", ctx);
      request.queryParams = { orgid: migrationParams.targetOrgId };
      request.body = { orgID: migrationParams.targetOrgId };

      await request.send();
      fileLogger.logger(
        `✅ Lambda service request sent successfully for orgID ${migrationParams.targetOrgId}`,
      );
    }

    console.log("🎉 Migration completed successfully!");
  } catch (error) {
    const errMessage = "❌ Error during migration:";
    console.error(errMessage, error);
    throw errMessage;
  }
};

void main();
