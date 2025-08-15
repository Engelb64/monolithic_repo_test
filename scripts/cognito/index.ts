import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";
import type { CognitoIdentityServiceProvider } from "aws-sdk";

import {
  AWSUtils,
  CIDError,
  RoleCode,
  Utils,
  type IContext,
  type IUser,
  type IUserWithData,
} from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

type IPartialUser = {
  ID: string;
  firstName: string;
  lastName: string;
  loginID: string;
  orgID: string;
  archived?: boolean;
};

const usersTableName = "UsersMapping";

let orgID: string;
let migrationParams: {
  env: string;
  dryRun?: boolean;
  orgID?: string;
  password?: string;
};
let ctx: IContext;
let _cognitoConfig;
let defaultPassword;

const output: { existingUsers: Partial<IUser>[]; notExistingUsers: Partial<IUser>[] } = {
  existingUsers: [],
  notExistingUsers: [],
};

const getCognitoConfig = async () => {
  if (!_cognitoConfig) {
    _cognitoConfig = await ctx.queryConfig("cognito.json");
  }

  return _cognitoConfig;
};

const createUser = async (user: IPartialUser, password: string): Promise<{ ID: string }> => {
  const loginID = user.loginID.toLowerCase();
  const config = await getCognitoConfig();
  const payload = {
    MessageAction: "SUPPRESS",
    UserPoolId: config.userPoolID,
    Username: loginID,
    UserAttributes: [
      { Name: "email", Value: loginID },
      { Name: "name", Value: `${user.lastName}, ${user.firstName}` },
      { Name: "custom:orgid", Value: user.orgID },
      { Name: "custom:userid", Value: user.ID },
      { Name: "custom:ismagiclink", Value: "false" },
      { Name: "custom:magiclinkattempts", Value: "0" },
    ],
  };
  const account: CognitoIdentityServiceProvider.AdminCreateUserResponse =
    await ctx.params?.CognitoClient.adminCreateUser(payload).promise();

  ctx.logger.info(`User ${loginID} created in Cognito with ID ${user.ID}.`, { account });

  await setPassword({ password, userID: loginID, userPoolID: config.userPoolID });
  return { ID: user.ID };
};

const setPassword = async ({
  password,
  userID,
  userPoolID,
}: {
  password: string;
  userID: string;
  userPoolID: string;
}) => {
  const payload = {
    UserPoolId: userPoolID,
    Username: userID,
    Password: password,
    Permanent: true,
  };

  ctx.logger.info(`Setting the password in Cognito for ${userID}.`);
  await ctx.params?.CognitoClient.adminSetUserPassword(payload)
    .promise()
    .catch((err) => {
      ctx.logger.error(`Error on setting user ${userID} password`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    });
  ctx.logger.info("Cognito set password success");
};

const blockUser = async (username: string) => {
  const usernameLowerCase = username.toLowerCase();
  const config = await getCognitoConfig();
  const payload = {
    UserPoolId: config.userPoolID,
    Username: usernameLowerCase,
  };

  await ctx.params?.CognitoClient.adminDisableUser(payload)
    .promise()
    .catch((err) => {
      if (err.code === "UserNotFoundException") {
        ctx.logger.error(`Failed to disable user ${usernameLowerCase}. Not found.`, {
          error: err,
        });
        return null;
      }

      ctx.logger.error(`Error on updating email for user ${usernameLowerCase}`, { error: err });
      throw err;
    });
};

const getCognitoUser = async (
  username: string,
): Promise<CognitoIdentityServiceProvider.AdminGetUserResponse | null> => {
  const usernameLowerCase = username.toLowerCase();
  const config = await getCognitoConfig();
  const payload = {
    UserPoolId: config.userPoolID,
    Username: usernameLowerCase,
  };

  try {
    const user = await ctx.params?.CognitoClient.adminGetUser(payload).promise();
    return user;
  } catch (err) {
    // @ts-expect-error TS18046
    if (err.code === "UserNotFoundException") {
      ctx.logger.warn(`Failed to get user ${usernameLowerCase}. Not found.`, { error: err });
      return null;
    }

    ctx.logger.error(`Error on getting user ${usernameLowerCase}`, { error: err });
    throw err;
  }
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

const main = async () => {
  const filePath = path.resolve("input", "input.json");
  try {
    migrationParams = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("Please provide input/input.json file with configuration.");
    throw err;
  }
  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(migrationParams.env);

  orgID = migrationParams.orgID || "";
  defaultPassword = migrationParams.password;
  const { dryRun } = migrationParams;

  ctx = getCtxMock(true);
  const { env: paramEnv } = migrationParams;
  ctx.env = paramEnv;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  ctx.params.CognitoClient = AWSUtils.createCognito();
  process.env.DB_ENV = paramEnv;

  const allUsers = await getUsers();
  for (const user of allUsers) {
    const cognitoUser = await getCognitoUser(user?.emailAddress);
    if (cognitoUser) {
      output.existingUsers.push({
        ID: user.ID,
        archived: user.archived,
        loginID: user.loginID,
      });
    } else {
      const newUser: IPartialUser = {
        ID: user.ID,
        archived: user.archived,
        loginID: user.loginID,
        lastName: user.lastName,
        firstName: user.firstName,
        orgID: user.orgID,
      };
      output.notExistingUsers.push(newUser);
      if (!dryRun) {
        try {
          await createUser(newUser, defaultPassword);
          fileLogger.logger(`User with email ${newUser.loginID} was created`);
          if (newUser.archived) {
            await blockUser(newUser.loginID);
            fileLogger.logger(`User with email ${newUser.loginID} was disabled`);
          }
          await Utils.wait(500);
        } catch (err) {
          fileLogger.logger(
            `User with email ${newUser.loginID} failed to be created ${JSON.stringify(
              err,
              null,
              4,
            )}`,
          );
        }
      }
    }
  }
  fileLogger.logger(JSON.stringify(output, null, 4));
  fileLogger.logger(`Existing users length = ${output.existingUsers.length}`);
  fileLogger.logger(`Not existing users length = ${output.notExistingUsers.length}`);
};

void main();
