import { writeFileSync } from "fs";
import * as AWS from "aws-sdk";
import axios from "axios";

import {
  FeatureTogglesV2,
  getCtx,
  loadConfig,
  Services,
  UserAdapter,
  type IContext,
  type IUser,
} from "@core/common";
import { DynamoDBClient, getDBClient } from "@core/dynamodb";
import { Connectors } from "@core/erp-connectors/src/lib/connectors/base/Connectors";
import type { IntacctERPConnectorV2 } from "@core/erp-connectors/src/lib/connectors/intacct/IntacctERPConnectorV2";
import type { NetSuiteConnectorV2 } from "@core/erp-connectors/src/lib/connectors/netsuite/NetSuiteConnectorV2";
import type { QuickBooksOnlineConnector } from "@core/erp-connectors/src/lib/connectors/quickbooks/QuickBooksOnlineConnector";
import { CenterLogger, type ILogger } from "@core/logger";

import { LaunchDarklyClient } from "../../../../packages/feature-flags/src/server";
import input from "../inputs/base.json";

export const USERS_TABLE = "UsersMapping";

export const getContextForLogin = async ({
  env,
  loginID,
  orgID,
  logLevel = "verbose",
}: {
  env: string;
  logLevel: "info" | "verbose";
  loginID: string;
  orgID: string | null;
}): Promise<IContext> => {
  const logger: ILogger = new CenterLogger("scripts-erp-connectors", "0.0.0", logLevel);

  const ctx: IContext = getCtx(undefined, logger, loadConfig(env), {
    dbClient: new DynamoDBClient(),
    SecretsManager: AWS.SecretsManager,
    LambdaServiceRequest: Services.LambdaServiceRequest,
    axiosInstance: axios.create({ validateStatus: (status) => status < 500 }),
  });

  const users = await getDBClient(ctx).read<IUser>("UsersMapping", {
    indexName: "loginID-index",
    key: { loginID: loginID.toLowerCase() },
    ...(orgID && { filter: { orgID } }),
  });

  if (users.length !== 1 || !users[0]) throw new Error("Failed to get user.");

  const user = UserAdapter.transformUser(users[0]);
  user.toggles = await FeatureTogglesV2.getForUser(user, ctx);

  ctx.user = user;

  ctx.params = {
    ...ctx.params,
    featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
  };

  return ctx;
};

export const saveDataToJSON = (fileName, data) => {
  writeFileSync(`${fileName}.json`, JSON.stringify(data, null, 2));
};

export type ConnectorTypes =
  | QuickBooksOnlineConnector
  | IntacctERPConnectorV2
  | NetSuiteConnectorV2;

export async function withConnector<T extends ConnectorTypes>(
  callback: (ctx: IContext, connector: T) => Promise<void>,
  options: { logLevel: "info" | "verbose" },
) {
  try {
    const { logLevel } = options;
    const allowedEnvs = new Set(["dev", "stage", "prod"]);

    const { env, centerLoginID, orgID, FEATURE_FLAGS_SDK_KEY } = input;

    if (!env || !allowedEnvs.has(env)) {
      throw "Invalid env";
    }
    if (!centerLoginID) {
      throw "Missing centerLoginID";
    }

    process.env.TSID_ENVIRONMENT = env;
    process.env.DB_ENV = env;
    process.env.FEATURE_FLAGS_SDK_KEY = FEATURE_FLAGS_SDK_KEY;

    const ctx = await getContextForLogin({ env, loginID: centerLoginID, orgID, logLevel });
    const connector = (await Connectors.getActiveConnector(ctx)) as T;

    await callback(ctx, connector);
  } catch (error) {
    console.error(error);
  }
}
