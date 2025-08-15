import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { Organizations, TMCName, type IOrganization } from "@core/center-sdk";
import { RoleCode, Services, Utils, type IContext, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { BaseTMC, type BusinessInfo, type SpotnanaTMC } from "@core/tmcs";

const usersTableName = "UsersMapping";
let inactiveUsers: { centerID: string; spotnanaID: string }[] = [];
let activeUserInCenterAndInactiveInSpotnana: {
  centerID: string;
  centerIdsWithSameEmail: { ID: string; archived: boolean; spotnanaID?: string }[];
  email: string;
  spotnanaID: string;
  spotnanaIdsWithSameEmail: any[];
}[] = [];
let failedToUpdateUsers: string[] = [];

const fetchSpotnanaUsersByEmail = async (
  spotnanaOrgID: string,
  email: string,
  tmcClient: SpotnanaTMC,
) => {
  const url = `v2/users?companyId=${spotnanaOrgID}&email=${email}&includeInactive=true`;
  const rest = await tmcClient.callAPI("GET", url, {});
  return rest.elements || [];
};

const getAllSpotnanaOrgs = async (ctx: IContext): Promise<IOrganization[]> => {
  const organizations = await Organizations.getOrganizationsPrivate(ctx);
  return organizations.filter(
    (item) => (item as IOrganization)?.partnerFields?.spotnana?.orgID,
  ) as IOrganization[];
};

const getUsers = async (orgID: string, ctx: IContext) => {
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

const processPolicies = async (org: IOrganization, tmcClient: SpotnanaTMC): Promise<void> => {
  const spotnanaOrgId = org.partnerFields?.spotnana?.orgID || "";
  const policies = await tmcClient.getPolicies(spotnanaOrgId);
  const defaultPolicy = policies.find((pol) => pol.name === "DEFAULT");

  if (defaultPolicy) {
    const defaultPolicyDetails = await tmcClient.getPolicyDetails(spotnanaOrgId, defaultPolicy.id);

    // Handle inPolicyApprovalInfo
    if (defaultPolicyDetails.inPolicyApprovalInfo) {
      if (Array.isArray(defaultPolicyDetails.inPolicyApprovalInfo)) {
        defaultPolicyDetails.inPolicyApprovalInfo.forEach((info) => {
          info.isManagerApprover = true;
        });
      } else {
        defaultPolicyDetails.inPolicyApprovalInfo.isManagerApprover = true;
      }
    }

    // Handle outOfPolicyApprovalInfo
    if (defaultPolicyDetails.outOfPolicyApprovalInfo) {
      if (Array.isArray(defaultPolicyDetails.outOfPolicyApprovalInfo)) {
        defaultPolicyDetails.outOfPolicyApprovalInfo.forEach((info) => {
          info.isManagerApprover = true;
        });
      } else {
        defaultPolicyDetails.outOfPolicyApprovalInfo.isManagerApprover = true;
      }
    }

    fileLogger.logger(`Updating policy for org = ${spotnanaOrgId}`);

    const url = `v2/companies/${spotnanaOrgId}/policies/${defaultPolicyDetails.id}`;
    await tmcClient.callAPI("PUT", url, defaultPolicyDetails, null);
    fileLogger.logger(`Policy for org = ${spotnanaOrgId} was updated`);
  }
};

const processApprovers = async (
  org: IOrganization,
  tmcClient: SpotnanaTMC,
  ctx: IContext,
): Promise<void> => {
  const allUsersInOrg = await getUsers(org.ID, ctx);

  const spotnanaUsersWithApprovers = allUsersInOrg.filter(
    (user) => user.defaultApprover?.ID && user?.integrationInfo?.spotnana?.externalID,
  );

  fileLogger.logger(`Got ${spotnanaUsersWithApprovers.length} spotnana users in org: ${org.ID}`);

  for (const spotnanaUser of spotnanaUsersWithApprovers) {
    const defaultApproverUser = allUsersInOrg.find(
      (user) => user.ID === spotnanaUser.defaultApprover?.ID,
    );
    const userExternalID = spotnanaUser?.integrationInfo?.spotnana?.externalID;
    const defaulApproverExternalID = defaultApproverUser?.integrationInfo?.spotnana?.externalID;

    if (defaulApproverExternalID) {
      // make an update
      fileLogger.logger(
        `make an update for user ${userExternalID} and set approver ${defaulApproverExternalID}`,
      );
      let userBusinessInfo: BusinessInfo | undefined = undefined;
      try {
        userBusinessInfo = await tmcClient.getUserBusinessInfo(userExternalID || "");
        userBusinessInfo.managerRef = {
          id: defaulApproverExternalID,
        };
        fileLogger.logger(`userBusinessInfo ${JSON.stringify(userBusinessInfo, null, 4)}`);
      } catch (err) {
        fileLogger.logger(
          `failed to get business info for user = ${userExternalID}`,
          JSON.stringify((err as { message?: string })?.message),
        );
        if ((err as { message?: string })?.message?.includes("INACTIVE_USER")) {
          if (spotnanaUser.archived) {
            inactiveUsers.push({
              centerID: spotnanaUser.ID,
              spotnanaID: userExternalID!,
            });
          } else {
            const email = spotnanaUser.emailAddress.toLocaleLowerCase();
            const centerIdsWithSameEmail = allUsersInOrg
              .filter((item) => item.emailAddress.toLocaleLowerCase() === email)
              .map((u) => ({
                ID: u.ID,
                archived: !!u.archived,
                spotnanaID: u.integrationInfo?.spotnana?.externalID,
              }));
            if (org.partnerFields?.spotnana?.orgID) {
              const spotnanaIdsWithSameEmail = await fetchSpotnanaUsersByEmail(
                org.partnerFields.spotnana.orgID,
                email,
                tmcClient,
              );
              activeUserInCenterAndInactiveInSpotnana.push({
                centerID: spotnanaUser.ID,
                spotnanaID: userExternalID!,
                centerIdsWithSameEmail,
                spotnanaIdsWithSameEmail,
                email,
              });
            }
          }
        }
      }

      if (userBusinessInfo) {
        try {
          await tmcClient.callAPI(
            "PUT",
            `v2/users/${userExternalID}/business-info`,
            userBusinessInfo,
            null,
          );
        } catch (err) {
          fileLogger.logger(
            `failed to update business info for user = ${userExternalID}`,
            JSON.stringify((err as { message?: string })?.message),
          );
          failedToUpdateUsers.push(userExternalID!);
        }
      }
    } else {
      fileLogger.logger(
        `failed an update for user ${userExternalID}. Missing external id ${defaulApproverExternalID}`,
      );
    }
  }
};

const main = async function () {
  let migrationParams: Record<string, any>;
  try {
    migrationParams = JSON.parse(
      readFileSync(path.resolve(__dirname, "./input/input.json"), "utf8"),
    );
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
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

  const allSpotnanaOrgs = await getAllSpotnanaOrgs(ctx);

  if (migrationParams.fetchSpotnanaOrgs) {
    fileLogger.logger("All spotnana orgs:");
    fileLogger.logger(
      JSON.stringify(
        allSpotnanaOrgs.map((item) => ({
          ID: item.ID,
          name: item.name,
          partnerFields: item.partnerFields,
        })),
        null,
        4,
      ),
    );
    return;
  }

  const includeOrgs: string[] = migrationParams.orgIds ?? [];
  const skipOrgs: string[] = migrationParams.skipOrgIds ?? [];

  const inputOrgIds = includeOrgs.length
    ? allSpotnanaOrgs.filter((item) => includeOrgs.includes(item?.ID))
    : allSpotnanaOrgs.filter((item) => !skipOrgs.includes(item?.ID));

  for (const item of inputOrgIds) {
    try {
      fileLogger.logger(`Processing org ${item.name} = ${item.ID}`);
      const tmcClient = BaseTMC.createTMCClient(ctx, TMCName.spotnana, item as IOrganization);
      await processPolicies(item as IOrganization, tmcClient);

      if (migrationParams.migrateApprovers) {
        fileLogger.logger(`Processing users for org ${item.name} = ${item.ID}`);
        await processApprovers(item as IOrganization, tmcClient, ctx);
        fileLogger.logger(
          `Inactive users for org ${item.name} = ${item.ID}`,
          JSON.stringify(inactiveUsers, null, 4),
        );
        fileLogger.logger(
          `Failed to update users for org ${item.name} = ${item.ID}`,
          JSON.stringify(failedToUpdateUsers, null, 4),
        );
        fileLogger.logger(
          `Inactive users in spotnana but active in Center for org ${item.name} = ${item.ID}`,
          JSON.stringify(activeUserInCenterAndInactiveInSpotnana, null, 4),
        );
        inactiveUsers = [];
        failedToUpdateUsers = [];
        activeUserInCenterAndInactiveInSpotnana = [];
      }

      fileLogger.logger(`Finished processing org ${item.name} = ${item.ID}`);

      await Utils.wait(1000);
    } catch (err) {
      fileLogger.logger(
        `Failed to update org with id ${(item as IOrganization)?.ID}`,
        JSON.stringify(err, null, 4),
      );
    }
  }
};

void main();
