import { readFileSync } from "fs";
import path from "path";
import { backOff } from "exponential-backoff";
import pLimit from "p-limit";
import { z } from "zod";

import { AuthProviderApiError } from "@core/auth-provider";
import { wait } from "@core/common";

import { setupDependencies } from "./dependencies";
import Fetch from "./fetch";
import { inputSchema } from "./schemas";
import type {
  CenterDynamoUser,
  CenterOrganization,
  ScriptDependencies,
  ScriptInput,
  UserMigrationData,
} from "./types";

const canBeRetried = (error) =>
  error.statusCode === 429 || error.code === "TooManyRequestsException";

const BACKOFF_OPTIONS = {
  delayFirstAttempt: true,
  startingDelay: 100,
  retry: canBeRetried,
};

const main = async (): Promise<void> => {
  let inputJSON: Record<string, any>;
  try {
    inputJSON = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }

  const input = inputSchema.parse(inputJSON);
  const scriptDependencies = setupDependencies(input);

  await processOrganizations(scriptDependencies, input);
};

const processOrganizations = async (
  scriptDependencies: ScriptDependencies,
  scriptInput: ScriptInput,
): Promise<void> => {
  const { ctx } = scriptDependencies;

  for await (const organization of Fetch.organizations(ctx, scriptInput)) {
    try {
      ctx.logger.set("requestid", organization.ID);
      ctx.logger.info(`Processing organization '${organization.name}'`);

      await processCenterDynamoUsers(scriptDependencies, organization);
    } catch (error) {
      ctx.logger.error(`Error processing organization '${organization.name}'`, { error });
    } finally {
      ctx.logger.info(`Organization '${organization.name}' processed`);
    }
  }
};

const processCenterDynamoUsers = async (
  scriptDependencies: ScriptDependencies,
  organization: CenterOrganization,
): Promise<void> => {
  const { ctx, fronteggClient } = scriptDependencies;
  const users = await Fetch.dynamoUsersByOrgID(ctx, organization.ID);

  const migrationDataLimit = pLimit(1);

  const rawMigrationData = await Promise.all(
    users.map((user) =>
      migrationDataLimit(() =>
        backOff(() => getMigrationData(scriptDependencies, user), BACKOFF_OPTIONS),
      ),
    ),
  );

  const migrationData = rawMigrationData.filter(Boolean) as UserMigrationData[];

  const chunkSize = 1000;
  for (let i = 0; i < migrationData.length; i += chunkSize) {
    const chunk = migrationData.slice(i, i + chunkSize);

    const processID = await backOff(
      () =>
        fronteggClient.createUsersInBulk({
          users: chunk.map((data) => ({
            email: data.user.loginID,
            firstName: data.user.firstName,
            lastName: data.user.lastName,
            orgUserID: data.user.ID,
            orgID: data.user.orgID,
          })),
        }),
      BACKOFF_OPTIONS,
    );

    await waitForBulkUsersCreation(scriptDependencies, processID);
  }

  const updateUsersLimit = pLimit(1);

  await Promise.allSettled(
    migrationData.map((userData) =>
      updateUsersLimit(() =>
        backOff(() => updateUserInFrontegg(scriptDependencies, userData), BACKOFF_OPTIONS),
      ),
    ),
  );
};

const waitForBulkUsersCreation = async (
  scriptDependencies: ScriptDependencies,
  processID: string,
) => {
  const { ctx, fronteggClient } = scriptDependencies;
  let state = "NotStarted";

  do {
    ctx.logger.info(`Waiting for bulk users creation process '${processID}'`);

    const { state: processState } = await backOff(
      () => fronteggClient.getBulkUsersCreationStatus(processID),
      BACKOFF_OPTIONS,
    );

    state = processState;

    await wait(5_000);
  } while (state !== "CompletedWithErrors" && state !== "Completed");
};

const getMigrationData = async (
  scriptDependencies: ScriptDependencies,
  user: CenterDynamoUser,
): Promise<UserMigrationData | undefined> => {
  const { ctx } = scriptDependencies;

  try {
    // validate email
    z.string().email().parse(user.loginID);

    ctx.logger.info(`Gathering migration data for user '${user.loginID}'`);
    const [sameEmailUsers, cognitoUser] = await Promise.all([
      Fetch.dynamoUsersByEmail(ctx, user.loginID),
      Fetch.cognitoUserByEmail(ctx, user.loginID),
    ]);

    ctx.logger.info(`Migration data gathered for user '${user.loginID}'`);

    return {
      cognitoUser,
      sameEmailUsers,
      user,
    };
  } catch (error) {
    if (canBeRetried(error)) {
      throw error;
    }

    ctx.logger.error(`Error processing user '${user.loginID}'`, { error });

    return undefined;
  }
};

const updateUserInFrontegg = async (
  scriptDependencies: ScriptDependencies,
  migrationData: UserMigrationData,
): Promise<void> => {
  const { ctx, fronteggClient } = scriptDependencies;

  try {
    ctx.logger.info(`Updating user '${migrationData.user.loginID}' in Frontegg`);

    const fronteggUser = await fronteggClient.getUserByEmail(migrationData.user.loginID);
    if (!fronteggUser) {
      ctx.logger.warn(`Frontegg user not found for email '${migrationData.user.loginID}'`);

      return;
    }

    const activeSameEmailUsers = migrationData.sameEmailUsers.filter((user) => !user.archived);
    if (activeSameEmailUsers.length === 0) {
      await fronteggClient.setUserOrganizations(fronteggUser.ID, {
        [migrationData.user.orgID]: migrationData.user.ID,
      });

      await fronteggClient.disableUser(fronteggUser.ID);

      return;
    }

    const organizationMetadata = Object.fromEntries(
      activeSameEmailUsers.map((user) => [user.orgID, user.ID]),
    );

    await fronteggClient.setUserOrganizations(fronteggUser.ID, organizationMetadata);

    await (migrationData.cognitoUser.enabled
      ? fronteggClient.enableUser(fronteggUser.ID)
      : fronteggClient.disableUser(fronteggUser.ID));

    ctx.logger.info(`User '${migrationData.user.loginID}' updated in Frontegg`);
  } catch (error) {
    if (!canBeRetried(error)) {
      ctx.logger.error(`Error updating user '${migrationData.user.loginID}'`, { error });
    }

    throw error;
  }
};

void main();
