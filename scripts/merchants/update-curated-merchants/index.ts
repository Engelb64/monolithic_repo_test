import { error, log } from "console";
import fs from "fs";
import path from "path";
import { getCtxMock } from "@scripts/mock";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";

import { Config, Services, type IDependencies } from "@core/common";
import { MongoInstance, type IMongoConfig } from "@core/mongo";

import { UpdateCuratedMerchants } from "./updateCuratedMerchants";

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
        choices: ["local", "stage", "prod"] as const,
        nargs: 1,
      },
      input: {
        alias: ["i"],
        type: "string",
        description: "Path to Production_Curated_Merchants.xlsx (see README for details)",
        default: "./Production_Curated_Merchants.xlsx",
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
  const { input } = argv;
  let { dbName } = argv;

  if (!input.endsWith("Production_Curated_Merchants.xlsx")) {
    throw new Error("Input file must end with 'Production_Curated_Merchants.xlsx'");
  }
  if (!fs.existsSync(input)) {
    throw new Error(`Input file does not exist: ${input}`);
  }

  const params: IDependencies = {
    IsIntegrationTest: true, // Needed for Config.mockKey and reading/writing outside of localhost
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  // Make sure we load config for the correct environment
  process.env.TSID_ENVIRONMENT = env == "local" ? "dev" : env;

  const ctx = getCtxMock(false, params);
  if (!ctx.params) {
    throw new Error("ctx.params is blank!");
  }

  // Now that we have ctx, we can overload MongoDB to ensure local writes go to localhost
  // and the dbName has a suffix that matches sync-prod-merchants.
  if (env.startsWith("local")) {
    if (!dbName.endsWith("Prod")) {
      dbName += "Prod";
    }
    Config.mockKey(ctx, "mongodb", {
      privateEndpoint: "mongodb://localhost:27017",
      defaultDatabase: dbName,
    } as IMongoConfig);
  }

  ctx.params.MongoInstance = new MongoInstance(ctx, dbName);

  try {
    log(`Updating curated merchants and rules in env: ${env}`);

    const migrate = new UpdateCuratedMerchants(ctx, dbName, input);
    await migrate.updateCuratedMerchantsAndRules();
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
