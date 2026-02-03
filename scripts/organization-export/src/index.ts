import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { getCtxMock } from "@scripts/mock";

import { CIDError, Env, RoleCode, Services, Utils, type IContext } from "@core/common";

// Disable the "migrate to aws-sdk v3" warning
process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = "1";

async function getPolicyMappings({
  ctx,
  orgID,
  outputPath,
}: {
  ctx: IContext;
  orgID: string;
  outputPath: string;
}): Promise<void> {
  const request = Utils.getLambdaServiceRequest(
    "expenses",
    3,
    0,
    "GET",
    "/v3.0/policies/mappings",
    ctx,
  );

  let allMappings: unknown[] = [];
  try {
    allMappings = await request.send();
  } catch (error) {
    if ((error as any).statusCode == 404) {
      allMappings = [];
    } else {
      throw new CIDError(`Error retrieving policies for orgID ${orgID}`, { cause: error });
    }
  }

  const outputFile = path.resolve(outputPath, `PolicyMappings-${orgID}.json`);
  writeFileSync(outputFile, JSON.stringify(allMappings, null, 2), "utf8");
  console.log(`  Saved ${allMappings.length} records to: ${outputFile}`);
}

async function getPolicies({
  ctx,
  orgID,
  outputPath,
}: {
  ctx: IContext;
  orgID: string;
  outputPath: string;
}): Promise<void> {
  const request = Utils.getLambdaServiceRequest("expenses", 3, 0, "GET", "/v3.0/policies", ctx);

  let allPolicies: unknown[] = [];
  try {
    allPolicies = await request.send();
  } catch (error) {
    if ((error as any).statusCode == 404) {
      allPolicies = [];
    } else {
      throw new CIDError(`Error retrieving policies for orgID ${orgID}`, { cause: error });
    }
  }

  const outputFile = path.resolve(outputPath, `Policies-${orgID}.json`);
  writeFileSync(outputFile, JSON.stringify(allPolicies, null, 2), "utf8");
  console.log(`  Saved ${allPolicies.length} records to: ${outputFile}`);
}

async function getFlags({
  ctx,
  orgID,
  outputPath,
}: {
  ctx: IContext;
  orgID: string;
  outputPath: string;
}): Promise<void> {
  const allFlags: unknown[] = [];

  let offset = "";
  for (;;) {
    const request = Utils.getLambdaServiceRequest("flags", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { limit: 500 };
    if (offset) {
      request.queryParams.offset = offset;
    }

    const response = await request.send();
    const { items, pagination } = response;

    if (items?.length) {
      allFlags.push(...items);
    }
    if (!items?.length || pagination.offset == null) {
      break;
    } else {
      ({ offset } = pagination);
    }
  }

  const outputFile = path.resolve(outputPath, `Flags-${orgID}.json`);
  writeFileSync(outputFile, JSON.stringify(allFlags, null, 2), "utf8");
  console.log(`  Saved ${allFlags.length} records to: ${outputFile}`);
}

/* eslint-disable unicorn/prefer-top-level-await */
async function main(): Promise<void> {
  let orgIDs: string[];
  try {
    // Not really a CSV file, but the treat it as such, also ignoring commented-out lines
    orgIDs = readFileSync(path.resolve(__dirname, "../input.csv"), "utf8")
      .split("\n")
      .filter((line) => line.trim() !== "" && !line.startsWith("#") && !line.startsWith("//"))
      .map((line) => (line ?? "").split(",")[0]!.trim());
  } catch (err) {
    console.error("Please provide input.csv file with a valid list of orgIDs (one per line).");
    throw err;
  }

  const ctx = getCtxMock(true);
  ctx.env = Env.prod;
  ctx.params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };

  // Tell the lambda that we're a CR user (this feels like a security issue)
  ctx.user.roles = [RoleCode.CR];

  console.log(`Starting export for ${orgIDs.length} organizations`);
  for (const orgID of orgIDs) {
    // Sleep a second to avoid overwhelming the servers
    await Utils.wait(1000);

    ctx.user.orgID = orgID;
    console.log(`Exporting data for organization: ${orgID}`);

    const outputPath = path.resolve(__dirname, "../output", orgID);
    console.log(`  Output path: ${outputPath}`);
    mkdirSync(outputPath, { recursive: true });

    try {
      await Promise.all([
        getFlags({ ctx, orgID, outputPath }),
        getPolicies({ ctx, orgID, outputPath }),
        getPolicyMappings({ ctx, orgID, outputPath }),
      ]);
    } catch (error) {
      console.error(
        `  Error exporting data for organization ${orgID}: ${(error as Error).message}`,
        { error },
      );
      console.error("  Please fix the error handler and re-run this script.");
      // eslint-disable-next-line unicorn/no-process-exit
      process.exit(1);
    }
  }
}

if (require.main === module) {
  void main();
}
