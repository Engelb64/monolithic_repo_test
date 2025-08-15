import path from "path";
import AWS from "aws-sdk";
import fs from "fs-extra";
import minimist from "minimist";

type CLIArgs = {
  dryRun: boolean;
  env: string;
  keep: number;
  region: string;
  log?: string;
  silent?: boolean;
  summary?: boolean;
};

// Parse CLI arguments with defaults
const args = minimist<CLIArgs>(process.argv.slice(2), {
  default: {
    env: "stage", // --env=stage
    keep: 30, // --keep=30
    region: "us-west-2", // --region=us-west-2
    silent: false, // --silent (default off)
    summary: false, // --summary (default off)
  },
  boolean: ["dry-run", "silent", "summary"], // Boolean flags
  string: ["log"], // --log=output.log
});

AWS.config.update({ region: args.region });
const lambda = new AWS.Lambda();

const ENVIRONMENT_FILTER: string = args.env;
const VERSIONS_TO_KEEP: number = args.keep;
const DRY_RUN: boolean = args["dry-run"];
const LOG_FILE: string | null = args.log ? path.resolve(args.log) : null;
const SILENT: boolean = args["silent"] ?? false;
const SUMMARY: boolean = args["summary"] ?? false;

const startTime = new Date();

// log output to console and optionally a file
function logMessage(message: string): void {
  if (!SILENT) {
    console.log(message);
  }
  if (LOG_FILE) {
    fs.appendFileSync(LOG_FILE, message + "\n");
  }
}

async function listFunctions(): Promise<AWS.Lambda.FunctionConfiguration[]> {
  const functions: AWS.Lambda.FunctionConfiguration[] = [];
  const params: AWS.Lambda.ListFunctionsRequest = {};
  do {
    const response = await lambda.listFunctions(params).promise();
    functions.push(...response.Functions!);
    params.Marker = response.NextMarker;
  } while (params.Marker);

  return functions.filter((fn) => fn.FunctionName!.includes(ENVIRONMENT_FILTER));
}

async function getFunctionVersions(
  functionName: string,
): Promise<AWS.Lambda.FunctionConfiguration[]> {
  const versions: AWS.Lambda.FunctionConfiguration[] = [];
  const params: AWS.Lambda.ListVersionsByFunctionRequest = { FunctionName: functionName };
  do {
    const response = await lambda.listVersionsByFunction(params).promise();
    versions.push(...response.Versions!);
    params.Marker = response.NextMarker;
  } while (params.Marker);

  return versions
    .filter((v) => v.Version !== "$LATEST") // Exclude $LATEST version
    .sort((a, b) => new Date(a.LastModified!).getTime() - new Date(b.LastModified!).getTime()); // Oldest first
}

async function getAliasedVersions(functionName: string): Promise<Set<number>> {
  try {
    const response = await lambda.listAliases({ FunctionName: functionName }).promise();
    return new Set(response.Aliases!.map((alias) => Number.parseInt(alias.FunctionVersion!, 10)));
  } catch (error) {
    logMessage(`  Warning: Unable to fetch aliases for ${functionName}: ${String(error)}`);
    return new Set();
  }
}

async function pruneFunctionVersions(functions: AWS.Lambda.FunctionConfiguration[]): Promise<void> {
  let totalFreedSpace = 0;
  let totalDeleted = 0;

  for (const fn of functions) {
    if (!fn.FunctionName) continue;
    if (!SUMMARY) logMessage(`Checking function: ${fn.FunctionName}`);

    const versions = await getFunctionVersions(fn.FunctionName);
    if (versions.length <= VERSIONS_TO_KEEP) {
      if (!SUMMARY) logMessage(`  Skipping ${fn.FunctionName}, not enough versions to prune.`);
      continue;
    }

    const aliasedVersions = await getAliasedVersions(fn.FunctionName);
    const latestVersions = new Set(
      versions.slice(-VERSIONS_TO_KEEP).map((v) => Number.parseInt(v.Version!, 10)),
    ); // Keep latest N
    const versionsToDelete = versions.filter(
      (version) =>
        !latestVersions.has(Number.parseInt(version.Version!, 10)) &&
        !aliasedVersions.has(Number.parseInt(version.Version!, 10)),
    );

    let freedSpace = 0;
    let deletedCount = 0;

    for (const version of versionsToDelete) {
      const codeSize = version.CodeSize || 0;
      if (!SUMMARY) {
        logMessage(
          `  ${DRY_RUN ? "[DRY-RUN] Would delete" : "Deleting"} function version ${
            version.Version
          } from ${fn.FunctionName}, freeing ${codeSize} bytes`,
        );
      }
      freedSpace += codeSize;
      deletedCount++;

      if (!DRY_RUN) {
        try {
          await lambda
            .deleteFunction({ FunctionName: fn.FunctionName, Qualifier: version.Version! })
            .promise();
          if (!SUMMARY)
            logMessage(`  Successfully deleted version ${version.Version} from ${fn.FunctionName}`);
        } catch (error) {
          logMessage(`  Error deleting version ${version.Version}: ${String(error)}`);
        }
      }
    }

    totalFreedSpace += freedSpace;
    totalDeleted += deletedCount;

    if (SUMMARY) {
      logMessage(
        `✔ ${fn.FunctionName}: ${DRY_RUN ? "Would Delete" : "Deleted"} ${deletedCount} versions, ${
          DRY_RUN ? "would free" : "freed"
        } ${(freedSpace / (1024 * 1024)).toFixed(2)} MB`,
      );
    }
  }

  logMessage(
    `\n Total space that would be freed: ${(totalFreedSpace / (1024 * 1024)).toFixed(
      2,
    )} MB (${totalDeleted} versions deleted)\n`,
  );
}

async function main() {
  logMessage("\n🔹 Running Lambda Version Pruning Script");
  logMessage(`   Start Time: ${startTime.toISOString()}`);
  logMessage(`   AWS Region: ${args.region}`);
  logMessage(`   Environment Filter: ${ENVIRONMENT_FILTER}`);
  logMessage(`   Versions to Keep: ${VERSIONS_TO_KEEP}`);
  logMessage(
    `   Dry Run Mode: ${DRY_RUN ? "Enabled (Simulation Only)" : "Disabled (Actual Deletion)"}`,
  );
  logMessage(`   Logging to: ${LOG_FILE || "Console Only"}`);
  logMessage(`   Silent Mode: ${SILENT ? "Enabled" : "Disabled"}`);
  logMessage(`   Summary Mode: ${SUMMARY ? "Enabled" : "Disabled"}\n`);

  try {
    const functions = await listFunctions();
    if (functions.length === 0) {
      logMessage(`No functions found matching environment: ${ENVIRONMENT_FILTER}`);
      return;
    }

    await pruneFunctionVersions(functions);
    const endTime = new Date();
    const executionTime = (endTime.getTime() - startTime.getTime()) / 1000;

    logMessage(
      DRY_RUN
        ? "Function version pruning simulation completed."
        : "Function version pruning completed.",
    );
    logMessage(
      `\n End Time: ${endTime.toISOString()} \n   Duration: ${executionTime.toFixed(2)} seconds`,
    );
  } catch (error) {
    logMessage(`Error: ${String(error)}`);
  }
}

await main();
