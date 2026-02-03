#!pnpm run exec
import { readFileSync, writeFileSync } from "fs";
import path from "path";
import { getCtxMock } from "@scripts/mock";
import type { CognitoIdentityServiceProvider } from "aws-sdk";
import { ObjectId } from "bson";
import { z } from "zod";

import {
  AWSUtils,
  EmailStatus,
  Env,
  RoleCode,
  Time,
  UserBase,
  type IContext,
  type IUserBase,
} from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

const usersTableName = "UsersMapping";

/** These are the prod/stage orgIDs used for CR users. */
const orgs = {
  [Env.prod]: "CenterID", // yes, that's a string not a uuid
  [Env.stage]: "*", // yes, it's an asterisk
} as const;

/** Config can override this */
let DRY_RUN = true;

/** zod schema for input.json */
const inputSchema = z.object({
  dryRun: z.boolean(),
  env: z.enum([Env.stage, Env.prod]),
  users: z
    .object({
      loginID: z.string(),
      firstName: z.string(),
      lastName: z.string(),
    })
    .array(),
});

/** Cache of cognito config data */
let _cognitoUserPoolID: string | undefined = undefined;

/**
 * Generate a reasonable password.
 */
const mkpasswd = (length = 24): string => {
  if (length < 12) {
    throw new Error("Minimum password length is 12 characters.");
  }
  const lc = "abcdefghijklmnopqrstuvwxyz";
  const uc = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const digits = "0123456789";
  const symbols = "!@#$%^&*()-_=+[]{}|;:,.<>?/";

  // build a string with at least 2 of each required character type
  let password = "";
  for (let i = 0; i < 2; i++) {
    password += lc.charAt(Math.floor(Math.random() * lc.length));
    password += uc.charAt(Math.floor(Math.random() * uc.length));
    password += digits.charAt(Math.floor(Math.random() * uc.length));
    password += symbols.charAt(Math.floor(Math.random() * uc.length));
  }

  // Fill out the rest of the password based on a reasonable likelihood of each character type
  for (let i = password.length; i < length; i++) {
    const rand = Math.random();
    if (rand < 0.3) {
      password += lc.charAt(Math.floor(Math.random() * lc.length));
    } else if (rand < 0.6) {
      password += uc.charAt(Math.floor(Math.random() * uc.length));
    } else if (rand < 0.9) {
      password += digits.charAt(Math.floor(Math.random() * digits.length));
    } else {
      password += symbols.charAt(Math.floor(Math.random() * symbols.length));
    }
  }

  // shuffle and return the password
  return [...password].sort(() => 0.5 - Math.random()).join("");
};

const getCognitoUserPoolID = async (ctx: IContext): Promise<string> => {
  if (_cognitoUserPoolID === undefined) {
    const cognitoConfig = await ctx.queryConfig("cognito.json");
    _cognitoUserPoolID = cognitoConfig.userPoolID;
    if (!_cognitoUserPoolID) {
      throw new Error("Couldn't load cognitoUserPoolID");
    }
  }
  return _cognitoUserPoolID;
};

const getOrCreateUser = async ({
  dbClient,
  orgID,
  loginID,
  firstName,
  lastName,
}: {
  ctx: IContext;
  dbClient: DynamoDBClient;
  firstName: string;
  lastName: string;
  loginID: string;
  orgID: string;
}): Promise<{ isNewUser: boolean; user: IUserBase }> => {
  const email = loginID.toLowerCase();

  let [user] = await dbClient.read<IUserBase>(usersTableName, {
    indexName: "loginID-index",
    key: {
      loginID: email,
    },
  });

  let isNewUser = false;
  if (!user) {
    if (DRY_RUN) {
      throw new Error("Dry-run mode cannot create a missing user");
    }

    const newUserID = new ObjectId().toString();
    const newUser: IUserBase = new UserBase({
      defaultApproverID: undefined,
      defaultApproverName: "!",
      defaultCostCenterID: undefined,
      defaultCostCenterName: "!",
      emailAddress: email,
      emailStatus: EmailStatus.undeliverable,
      firstName,
      fullName: `CR: ${firstName} ${lastName}`,
      ID: newUserID,
      lastName,
      loginID: email,
      orgID,
      roles: [RoleCode.CR],
      undeliverableReason: "bounce",
    });

    await dbClient.write({
      tableName: usersTableName,
      itemToPut: {
        key: newUserID,
        emailVerified: false,
        timeStamp: Time.now(),
        ...newUser,
      },
    });

    [user] = await dbClient.read<IUserBase>(usersTableName, {
      indexName: "loginID-index",
      key: {
        loginID: email,
      },
    });

    if (!user) {
      console.error(`Failed to create user with loginID ${email}`, { newUser });
      throw new Error(`Failed to create user with loginID ${email}`);
    }

    isNewUser = true;
  }

  return { isNewUser, user };
};

const setPassword = async ({
  ctx,
  password,
  loginID,
  userPoolID,
}: {
  ctx: IContext;
  loginID: string;
  password: string;
  userPoolID: string;
}) => {
  const payload = {
    UserPoolId: userPoolID,
    Username: loginID,
    Password: password,
    Permanent: true,
  };

  const cognitoClient = ctx.params!.CognitoClient as CognitoIdentityServiceProvider;

  console.log(`Setting the password in Cognito for ${loginID}.`);
  try {
    await cognitoClient.adminSetUserPassword(payload).promise();
  } catch (error) {
    console.error(`Error on setting user ${loginID} password`, JSON.stringify({ error }, null, 2));
    throw error;
  }
};

const getOrCreateCognitoUser = async ({
  ctx,
  user,
}: {
  ctx: IContext;
  user: IUserBase;
}): Promise<{
  cognitoUser: CognitoIdentityServiceProvider.AdminGetUserResponse;
  isNewCognitoUser: boolean;
  password: string;
}> => {
  const usernameLowerCase = user.loginID.toLowerCase();
  const userPoolID = await getCognitoUserPoolID(ctx);

  const cognitoClient = ctx.params!.CognitoClient as CognitoIdentityServiceProvider;
  let cognitoUser: CognitoIdentityServiceProvider.AdminGetUserResponse | undefined = undefined;
  let isNewCognitoUser = false;

  while (!cognitoUser) {
    try {
      cognitoUser = await cognitoClient
        .adminGetUser({
          UserPoolId: userPoolID,
          Username: usernameLowerCase,
        })
        .promise();
    } catch (err) {
      if ((err as any).code === "UserNotFoundException") {
        console.warn(`User ${usernameLowerCase} not found. Trying to create.`);
        cognitoUser = undefined;
      } else {
        console.error(`Error getting user ${usernameLowerCase}`, { error: err });
        throw err;
      }
    }

    if (cognitoUser) {
      break;
    }

    // Second time through the loop. This is an error.
    if (isNewCognitoUser) {
      console.error(`Failed to create cognito user with username ${usernameLowerCase}`);
      throw new Error(`Failed to create cognito user with username ${usernameLowerCase}`);
    }

    const payload = {
      MessageAction: "SUPPRESS",
      UserPoolId: userPoolID,
      Username: usernameLowerCase,
      UserAttributes: [
        { Name: "email", Value: user.loginID },
        { Name: "name", Value: `CR: ${user.lastName}, ${user.firstName}` },
        { Name: "custom:orgid", Value: user.orgID },
        { Name: "custom:userid", Value: user.ID },
      ],
    };

    console.info(`Create new user: ${usernameLowerCase}`);
    await ctx.params?.CognitoClient.adminCreateUser(payload).promise();

    isNewCognitoUser = true;
  }

  const password = mkpasswd(24);
  await setPassword({ ctx, password, loginID: user.loginID, userPoolID });

  return { isNewCognitoUser, cognitoUser, password };
};

const main = async () => {
  const input = inputSchema.parse(
    JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8")),
  );

  const orgID = orgs[input.env];
  if (!orgID) {
    throw new Error(`No orgID found for env ${input.env}`);
  }

  process.env.TSID_ENVIRONMENT = input.env;
  process.env.DB_ENV = input.env;

  const ctx = getCtxMock(true, { CognitoClient: AWSUtils.createCognito() });
  ctx.env = input.env;
  ctx.user.roles = [RoleCode.CR];

  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);

  DRY_RUN = input.dryRun;
  if (DRY_RUN) {
    console.log("Running in dry run mode. No users will be created.");
  }

  const invalidUsers: unknown[] = [];
  for (const userInput of input.users) {
    if (userInput.loginID === "stage-cr@centerid.com") {
      console.error(
        "Input file contains stage-cr user. Please remove it before running the script.",
      );
      process.exit(1);
    }
    if (!/^(?:[\w.-]+\w)\+cr@getcenter.com$/.test(userInput.loginID)) {
      invalidUsers.push(userInput);
    }
  }
  if (invalidUsers.length > 0) {
    console.error(
      "Input file contains invalid users. Email address must be formatted as first.last+cr@getcenter.com.",
    );
    console.error(JSON.stringify(invalidUsers, null, 2));
    process.exit(1);
  }

  const output: Record<string, unknown>[] = [];
  for (const userInput of input.users) {
    let isNewUser: boolean = undefined!;
    let user: IUserBase = undefined!;
    let isNewCognitoUser: boolean = undefined!;
    let password: string = undefined!;
    let error: unknown = undefined!;
    try {
      ({ isNewUser, user } = await getOrCreateUser({
        ctx,
        dbClient,
        orgID,
        loginID: userInput.loginID,
        firstName: userInput.firstName,
        lastName: userInput.lastName,
      }));

      // console.log({ isNewUser, user });

      // let cognitoUser: CognitoIdentityServiceProvider.AdminGetUserResponse = undefined!;
      ({ isNewCognitoUser, /* cognitoUser, */ password } = await getOrCreateCognitoUser({
        ctx,
        user,
      }));

      // console.log({ isNewCognitoUser, cognitoUser, password });
    } catch (err) {
      if ((err as any).code === "CredentialsError") {
        throw err;
      }
      error = err;
    }
    output.push({
      isNewUser,
      isNewCognitoUser,
      loginID: user?.loginID,
      password,
      error,
    });
  }

  const outputFile = path.resolve(__dirname, `../output-${input.env}.json`);

  writeFileSync(outputFile, JSON.stringify(output, null, 2) + "\n");

  console.log(`Wrote output to ${outputFile}`);
};

if (require.main === module) {
  void main();
}
