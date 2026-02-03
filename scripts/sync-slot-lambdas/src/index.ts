/* eslint-disable unicorn/no-process-exit */
import { existsSync, readFileSync } from "fs";
import AWS, { config as awsConfig } from "aws-sdk";
import dotenv from "dotenv";
import minimist from "minimist";
import { ProxyAgent } from "proxy-agent";

// Disable the "migrate to aws-sdk v3" warning
process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = "1";

// This script doesn't use @core/common so needs to set up AWS proxy config manually.
const proxyUrl =
  process.env.HTTPS_PROXY ||
  process.env.https_proxy ||
  process.env.HTTP_PROXY ||
  process.env.http_proxy;
if (proxyUrl) {
  awsConfig.update({
    httpOptions: {
      agent: new ProxyAgent(),
    },
  });
}

const env = (process.env.TSID_ENVIRONMENT = "stage");
const dotenvFile = `${__dirname}/../../../.env`;

const lambda = new AWS.Lambda({ region: "us-west-2" });

type TCLIArgs = {
  dryRun?: boolean;
  force?: boolean;
  help?: boolean;
};

type TVersionInfo = { slot: string | undefined; stable: string | undefined };
type TFunctionVersionInfo = Record<string, TVersionInfo>;

function exitWithError(message: string): never {
  console.error(message);
  process.exit(1);
}

async function updateAlias({
  functionName,
  slot,
  versions,
}: {
  functionName: string;
  slot: string;
  versions: TVersionInfo;
}) {
  const params: AWS.Lambda.Types.UpdateAliasRequest = {
    FunctionName: functionName,
    FunctionVersion: versions.stable,
    Name: slot,
  };
  console.log(`Update ${functionName}:${slot} from ${versions.slot} to ${versions.stable}`);
  return await lambda.updateAlias(params).promise();
}

async function updateFunctions({
  slot,
  functions,
  force,
  dryRun,
}: {
  functions: TFunctionVersionInfo;
  slot: string;
} & TCLIArgs) {
  for (const [functionName, versions] of Object.entries(functions)) {
    if (!versions.stable) {
      console.log(`Skipping ${functionName}: no stable version`);
      continue;
    }
    if (!versions.slot) {
      console.log(`Skipping ${functionName}: no ${slot} slot`);
      continue;
    }
    if (versions.slot === versions.stable) {
      console.log(`Skipping ${functionName}: slot ${slot} already up to date`);
      continue;
    }
    if (
      versions.slot === "$LATEST" ||
      (versions.stable !== "$LATEST" &&
        Number.parseInt(versions.slot) > Number.parseInt(versions.stable))
    ) {
      if (force) {
        console.log(
          `Force downgrade ${functionName}: slot ${slot} is newer: ${versions.slot} > ${versions.stable}`,
        );
      } else {
        console.log(
          `Skipping ${functionName}: slot ${slot} is newer: ${versions.slot} > ${versions.stable}`,
        );
        continue;
      }
    }
    if (dryRun) {
      console.log(
        `DRY RUN: did not update ${functionName}:${slot} from ${versions.slot} to ${versions.stable}`,
      );
    } else {
      await updateAlias({ functionName, slot, versions });
    }
  }
}

async function getAliasVersions({
  functionName,
  slot,
}: {
  functionName: string;
  slot: string;
}): Promise<TVersionInfo> {
  const listAliasParams: AWS.Lambda.Types.ListAliasesRequest = {
    FunctionName: functionName,
    MaxItems: 50, // asking for more will be ignored
    Marker: undefined,
  };
  const versions: TVersionInfo = {
    stable: undefined,
    slot: undefined,
  };
  let foundStable = false;
  let foundSlot = false;
  for (;;) {
    const results = await lambda.listAliases(listAliasParams).promise();
    if (!results || !results.Aliases) {
      break;
    }
    for (const alias of results.Aliases) {
      switch (alias.Name) {
        case "stable":
          versions.stable = alias.FunctionVersion;
          foundStable = true;
          break;
        case slot:
          versions.slot = alias.FunctionVersion ?? "";
          foundSlot = true;
          break;
      }
      if (foundStable && foundSlot) {
        break;
      }
    }
    if (!results.NextMarker) {
      break;
    }
    listAliasParams.Marker = results.NextMarker;
  }
  return versions;
}

async function getFunctions({ slot }: { slot: string }): Promise<TFunctionVersionInfo> {
  const getParams: AWS.Lambda.Types.ListFunctionsRequest = {
    FunctionVersion: undefined, // Ensure that only $LATEST is returned so this query doesn't take forever
    MaxItems: 50, // asking for more will be ignored
    Marker: undefined,
  };

  const functions: TFunctionVersionInfo = {};

  console.log("Getting lambda function names...");
  for (;;) {
    const results = await lambda.listFunctions(getParams).promise();
    if (!results?.Functions) {
      if (getParams.Marker) {
        break;
      } else {
        exitWithError(`Could not find any lambda functions in env: ${env}`);
      }
    }
    for (const fn of results.Functions!) {
      const functionName = fn.FunctionName!;
      if (!functionName.endsWith(env)) {
        // This will include all of the legacy dev lambdas, and a handful of appsync ones we don't want here.
        continue;
      }
      functions[functionName] = await getAliasVersions({ functionName, slot });
    }
    if (!results.NextMarker) {
      break;
    }
    getParams.Marker = results.NextMarker;
  }
  return functions;
}

const main = async (args: TCLIArgs) => {
  if (!existsSync(dotenvFile)) {
    exitWithError(`File does not exist: ${dotenvFile}`);
  }
  const envObj = dotenv.parse(readFileSync(dotenvFile));

  const slot = envObj.PULUMI_STAGE;
  if (!slot || !/^f\d+$/.test(slot)) {
    exitWithError(`Invalid PULUMI_STAGE: ${slot ?? "[BLANK]"}`);
  }

  const functions = await getFunctions({ slot });

  await updateFunctions({ slot, functions, ...args });
};

if (require.main === module) {
  // Parse CLI arguments with defaults
  const args = minimist<TCLIArgs>(process.argv.slice(2), {
    default: {
      dryRun: false, // --dry-run (default off)
      force: false, // --force (default off)
      help: false,
    },
    boolean: ["dry-run", "force", "help"], // Boolean flags
    alias: { dryRun: ["dry-run"] },
    unknown: (arg: string) => exitWithError(`Unrecognized argument: ${arg}`),
  });

  if (args.help) {
    console.log("Usage: pnpm run sync-slot-lambdas [--dry-run] [--force] [--help]");
    process.exit();
  }

  void main(args);
}
