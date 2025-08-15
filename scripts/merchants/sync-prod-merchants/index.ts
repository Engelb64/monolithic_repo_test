import { error, log } from "console";
import path from "path";
import { getCtxMock } from "@scripts/mock";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";

import { Config, Services, type IDependencies } from "@core/common";
import { MongoInstance, type IMongoConfig } from "@core/mongo";

import { SyncProdMerchants } from "./syncMerchants";

// Regardless of where we're writing, we need to read from prod
process.env.TSID_ENVIRONMENT = "prod";

const main = async (args: string[]) => {
  const argv = await yargs(args)
    .scriptName(`${path.basename(process.argv[0]!)} ${path.basename(process.argv[1]!)}`)
    .options({
      env: {
        alias: ["e"],
        type: "string",
        description: "Environment to write to",
        demandOption: true,
        choices: ["local", "stage"] as const,
        nargs: 1,
      },
      dbName: {
        type: "string",
        default: "Center",
        nargs: 1,
      },
    })
    .help()
    .alias("help", "h")
    .wrap(100)
    .version(false).argv;

  const { env } = argv;
  let { dbName } = argv;

  const params: IDependencies = {
    IsIntegrationTest: true, // Needed for Config.mockKey and reading/writing outside of localhost
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  const ctx = getCtxMock(false, params);
  if (!ctx.params) {
    throw new Error("ctx.params is blank!");
  }

  // Now that we have ctx, we can overload MongoDB to ensure local writes go to localhost
  if (env.startsWith("local")) {
    ctx.env = "dev";
    // Ensure the dbName has a suffix or the migration method will yell at us
    if (!dbName.endsWith("Prod")) {
      dbName += "Prod";
    }
    Config.mockKey(ctx, "mongodb", {
      privateEndpoint: "mongodb://localhost:27017",
      defaultDatabase: dbName,
    } as IMongoConfig);
  } else {
    ctx.env = env;
  }

  ctx.params.MongoInstance = new MongoInstance(ctx, dbName);

  try {
    log(`Syncing prod merchants and rules to ${env}`);

    const migrate = new SyncProdMerchants(ctx, dbName);
    await migrate.syncProdMerchants();
  } catch (err) {
    // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
    error(`ERROR: ${err}`);
  } finally {
    log("trying to close client");
    // Close mongodb connection or it won't let the process exit.
    await MongoInstance.close();
    log("Client closed. If the script hasn't exited, you should press control-C now.");
  }
};

if (require.main === module) {
  void main(hideBin(process.argv));
}
