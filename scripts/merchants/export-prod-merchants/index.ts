import { error, log } from "console";
import path from "path";
import { getCtxMock } from "@scripts/mock";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";

import { Services, type IDependencies } from "@core/common";
import { MongoInstance } from "@core/mongo";

import { ExportProdMerchants } from "./exportMerchants";

// Regardless of where we're writing, we need to read from prod
process.env.TSID_ENVIRONMENT = "prod";

const main = async (args: string[]) => {
  const argv = await yargs(args)
    .scriptName(`${path.basename(process.argv[0]!)} ${path.basename(process.argv[1]!)}`)
    .options({
      outputPath: {
        alias: ["o"],
        type: "string",
        description: "Path to output directory (see README for details)",
        default: ".",
        nargs: 1,
      },
    })
    .help()
    .alias("help", "h")
    .wrap(100)
    .version(false).argv;

  const { env, outputPath } = argv as Record<string, string>;

  const params: IDependencies = {
    IsIntegrationTest: true, // Needed for Config.mockKey and reading/writing outside of localhost
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  const ctx = getCtxMock(false, params);
  ctx.env = "prod";
  if (!ctx.params) {
    throw new Error("ctx.params is blank!");
  }

  ctx.params.MongoInstance = new MongoInstance(ctx, "Center");

  try {
    log(`Exporting prod merchants and rules to ${env}`);

    const migrate = new ExportProdMerchants(ctx, outputPath!);
    await migrate.exportProdMerchants();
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
