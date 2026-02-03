import { FronteggClient } from "@core/auth-provider";
import { getCtx, loadConfig, Services } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { CenterLogger } from "@core/logger";
import { EventStore } from "@core/users/src/service/EventStore";

import PackageJSON from "../package.json";
import type { ScriptDependencies, ScriptInput } from "./types";

export const setupDependencies = (input: ScriptInput): ScriptDependencies => {
  process.env.TSID_ENVIRONMENT = input.env;

  const logger = new CenterLogger(PackageJSON.name, PackageJSON.version);

  const fronteggClient = new FronteggClient({
    clientID: input.frontegg.clientID,
    secret: input.frontegg.secret,
    logger,
  });

  const dbClient = new DynamoDBClient();

  const ctx = getCtx(undefined, logger, loadConfig(input.env), {
    LambdaServiceRequest: Services.LambdaServiceRequest,
    dbClient,
    eventStoreClient: EventStore.createEventStore(),
  });
  ctx.env = input.env;
  process.env.DB_ENV = input.env;
  dbClient.setCtx(ctx);

  return {
    ctx,
    fronteggClient,
  };
};
