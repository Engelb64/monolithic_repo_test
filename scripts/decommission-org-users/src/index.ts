#! pnpm run exec
import { readFileSync, writeFileSync } from "fs";
import path from "path";
import { getCtxMock } from "@scripts/mock";
import { z } from "zod";

import {
  ApiResponse,
  AWSUtils,
  CIDError,
  Env,
  RoleCode,
  Services,
  Utils,
  type IContext,
  type IUser,
  type IUserWithData,
} from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { EventStore } from "@core/users/src/service/EventStore";

/** input config will override this */
let DRY_RUN = true;

/** zod schema for input.json */
const inputSchema = z.object({
  dryRun: z.boolean(),
  outputPath: z.string(),
  env: z.enum([Env.stage, Env.prod]),
  orgIDs: z.string().array(),
  userIDs: z.string().array(),
  undo: z.boolean(),
  forceSync: z.boolean(),
});

const usersTableName = "UsersMapping";

const getUsers = async (ctx: IContext, orgID: string) => {
  const allUsers = await (ctx.params!.dbClient as DynamoDBClient).read<IUserWithData>(
    usersTableName,
    {
      indexName: "orgID-index",
      key: { orgID },
    },
  );
  return allUsers;
};

const getUser = async (ctx: IContext, userID: string) => {
  const allUsers = await (ctx.params!.dbClient as DynamoDBClient).get<IUserWithData>(
    usersTableName,
    {
      key: userID,
    },
  );
  return allUsers;
};

/*
 * Commented out for now because Frontegg has problems with the Amex proxy.
 * See https://github.com/frontegg/nodejs-sdk/issues/199
const decommissionUser = async (
  ctx: IContext,
  { user, undo, forceSync }: { forceSync: boolean; undo: boolean; user: IUser },
) => {
  if (DRY_RUN) {
    console.warn(`DRY RUN: skipping user: ${user.loginID}`);
    return ["dry-run"];
  }

  console.log(`Processing userID: ${user.ID}`);

  const request: Api.IRequest = {
    context: {
      principalID: "",
      requestID: "",
      user: "",
    },
    headers: {},
    httpMethod: "POST",
    resourcePath: "/v3.0/decommission/private",
    resourceURI: "",
    queryParams: {
      loginid: user.loginID,
      undo: undo ? "true" : "",
      force: forceSync ? "true" : "",
    },
  };

  try {
    const response = await PostUser.decommission(request, ctx);
    return response.body;
  } catch (error) {
    console.error(`Error decommissioning user ${user.loginID}: ${(error as any).body}`, {
      error: CIDError.exposeErrorProperties(error),
    });
    if (ApiResponse.isUnexpectedError(error)) {
      throw error;
    }
    return [`ERROR: ${(error as any).message}`];
  }
};
 */

const decommissionUserViaAPI = async (
  ctx: IContext,
  { user, undo, forceSync }: { forceSync: boolean; undo: boolean; user: IUser },
) => {
  if (DRY_RUN) {
    console.warn(`DRY RUN: skipping user: ${user.loginID}`);
    return ["dry-run"];
  }

  console.log(`Processing userID: ${user.ID}`);

  try {
    const request = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "POST",
      "/v3.0/decommission/private",
      ctx,
    );
    request.queryParams = {
      loginid: user.loginID,
      undo: undo ? "true" : "",
      force: forceSync ? "true" : "",
    };

    const response = await request.send();
    return response.results;
  } catch (error) {
    console.error(`Error decommissioning user ${user.loginID}: ${(error as any).body}`, {
      error: CIDError.exposeErrorProperties(error),
    });
    if (ApiResponse.isUnexpectedError(error)) {
      throw error;
    }
    return [`ERROR: ${(error as any).body}`];
  }
};

const main = async () => {
  const {
    FEATURE_FLAGS_SDK_KEY,
    FEATURE_FLAGS_API_KEY,
    // FRONTEGG_BASE_URL,
    // FRONTEGG_API_CLIENT_ID,
    // FRONTEGG_JWT_PUBLIC_KEY,
    // FRONTEGG_API_KEY,
    // FRONTEGG_API_GATEWAY_URL,
    // DOPPLER_CONFIG,
  } = process.env;

  if (!FEATURE_FLAGS_SDK_KEY) {
    console.error("FEATURE_FLAGS_SDK_KEY is not set. Don't forget to run via doppler");
    process.exit(1);
  }
  if (!FEATURE_FLAGS_API_KEY) {
    console.error("FEATURE_FLAGS_API_KEY is not set. Don't forget to run via doppler");
    process.exit(1);
  }
  // if (!FRONTEGG_BASE_URL) {
  //   console.error("FRONTEGG_BASE_URL is not set. Don't forget to run via doppler");
  //   process.exit(1);
  // }
  // if (!FRONTEGG_API_CLIENT_ID) {
  //   console.error("FRONTEGG_API_CLIENT_ID is not set. Don't forget to run via doppler");
  //   process.exit(1);
  // }
  // if (!FRONTEGG_JWT_PUBLIC_KEY) {
  //   console.error("FRONTEGG_JWT_PUBLIC_KEY is not set. Don't forget to run via doppler");
  //   process.exit(1);
  // }
  // if (!FRONTEGG_API_KEY) {
  //   console.error("FRONTEGG_API_KEY is not set. Don't forget to run via doppler");
  //   process.exit(1);
  // }
  // if (!FRONTEGG_API_GATEWAY_URL) {
  //   console.error("FRONTEGG_API_GATEWAY_URL is not set. Don't forget to run via doppler");
  //   process.exit(1);
  // }

  const input = inputSchema.parse(
    JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8")),
  );

  // if (input.env == Env.prod && DOPPLER_CONFIG !== "prod") {
  //   console.error(
  //     "Please rerun as `DOPPLER_CONFIG=prod pnpm run exec` in order to run against the prod",
  //   );
  //   process.exit(1);
  // }

  process.env.TSID_ENVIRONMENT = input.env;
  process.env.DB_ENV = input.env;

  /* eslint-disable unicorn/consistent-destructuring */
  const proxy =
    process.env.HTTPS_PROXY ||
    process.env.HTTP_PROXY ||
    process.env.https_proxy ||
    process.env.http_proxy;
  const proxyUrl = proxy ? new URL(proxy) : undefined;

  const ctx = getCtxMock(true, {
    // authProvider: new FronteggClient({
    //   clientID: FRONTEGG_API_CLIENT_ID,
    //   secret: FRONTEGG_API_KEY,
    // }),
    CognitoClient: AWSUtils.createCognito(),
    dbClient: new DynamoDBClient(),
    eventStoreClient: EventStore.createEventStore(),
    featureFlags: new LaunchDarklyClient({
      sdkKey: FEATURE_FLAGS_SDK_KEY,
      apiKey: FEATURE_FLAGS_API_KEY,
      proxyOptions: proxyUrl
        ? {
            host: proxyUrl.hostname,
            port: Number(proxyUrl.port),
            scheme: proxyUrl.protocol?.replace(":", ""),
            auth: proxyUrl.username ? `${proxyUrl.username}:${proxyUrl.password}` : undefined,
          }
        : undefined,
    }),
    LambdaServiceRequest: Services.LambdaServiceRequest,
  });
  ctx.env = input.env;
  ctx.user.roles = [RoleCode.CR];

  DRY_RUN = input.dryRun;
  if (DRY_RUN) {
    console.log("Running in dry run mode. No users will be modified.");
  }

  // Keep track of users we've already seen to avoid duplicates
  const seenUsers = new Set<string>();

  const results: {
    dryRun: boolean;
    timestamp: string;
    orgIDs: Record<string, Record<string, string[]>>;
    userIDs: Record<string, string[]>;
  } = {
    dryRun: DRY_RUN,
    timestamp: new Date().toISOString(),
    orgIDs: {},
    userIDs: {},
  };

  for (const orgID of input.orgIDs) {
    results.orgIDs[orgID] ??= {};
    console.log(`Processing orgID: ${orgID}`);

    const allUsers = await getUsers(ctx, orgID);
    if (allUsers.length === 0) {
      console.warn(`No users found for orgID: ${orgID}`);
      continue;
    }

    for (const user of allUsers) {
      if (seenUsers.has(user.ID)) {
        results.orgIDs[orgID]![user.ID] = ["duplicate"];
        continue;
      }

      // Disabled because Frontegg has problems with the Amex proxy.
      // Use API instead.
      // results.orgIDs[orgID]![user.ID] = await decommissionUser(ctx, {
      results.orgIDs[orgID]![user.ID] = await decommissionUserViaAPI(ctx, {
        user,
        undo: input.undo,
        forceSync: input.forceSync,
      });

      seenUsers.add(user.ID);
    }
  }

  for (const userID of input.userIDs) {
    if (seenUsers.has(userID)) {
      results.userIDs[userID] = ["duplicate"];
      continue;
    }

    const user = await getUser(ctx, userID);
    if (!user?.ID) {
      console.warn(`Unknown user: ${userID}`);
      results.userIDs[userID] = ["not found"];
      continue;
    }

    // Disabled because Frontegg has problems with the Amex proxy.
    // Use API instead.
    // results.userIDs[user.ID] = await decommissionUser(ctx, {
    results.userIDs[user.ID] = await decommissionUserViaAPI(ctx, {
      user,
      undo: input.undo,
      forceSync: input.forceSync,
    });

    seenUsers.add(user.ID);
  }

  const outputPath = path.resolve(__dirname, "..", input.outputPath);
  writeFileSync(outputPath, JSON.stringify(results, null, 2));
  console.log(`Decommissioning results written to ${outputPath}`);

  // Explicit exit seems required to disconnect from LaunchDarkly
  process.exit(0);
};

if (require.main === module) {
  void main();
}
