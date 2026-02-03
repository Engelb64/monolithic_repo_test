import { readFileSync } from "fs";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils, type IContext } from "@core/common";

import path = require("path");

const DELAY = 100;

const migrateRefreshListFields = async (
  ctx: IContext,
  orgid: string,
  dryRun = true,
): Promise<any> => {
  const request = Utils.getLambdaServiceRequest(
    "utils",
    3,
    0,
    "POST",
    "/v3.0/forms/migrate-refresh-list-fields",
    ctx,
  );
  request.queryParams = {
    dryRun,
    orgid,
  };

  const response = await request.send();
  console.log(`Processed org ${orgid}`, JSON.stringify(response));
};

const main = async function () {
  let migrationParams;

  try {
    const filePath = path.resolve("input.json");
    try {
      migrationParams = JSON.parse(readFileSync(filePath, "utf8"));
    } catch (err) {
      console.error("Please provide input.json file with configuration.");
      throw err;
    }
    const ctx = getCtxMock(true);
    ctx.env = migrationParams.env;
    ctx.user.roles = [RoleCode.CR];
    ctx.params = {
      LambdaServiceRequest: Services.LambdaServiceRequest,
    };

    const { dryRun } = migrationParams;
    let { orgIDs } = migrationParams;

    if (orgIDs.length === 0) {
      console.log("Organizations list is empty, fetching all organizations...");
      const orgsRequest = Utils.getLambdaServiceRequest(
        "organizations",
        3,
        0,
        "POST",
        "/v3.0/search/orgs/private",
        ctx,
      );
      orgsRequest.queryParams = {
        limit: 9999,
        orgidsonly: true,
      };
      orgIDs = await orgsRequest.send();
    }

    console.log("Organizations to process:", orgIDs);

    for (const orgID of orgIDs) {
      await Utils.wait(DELAY);
      try {
        await Utils.retry(
          () => migrateRefreshListFields(ctx, orgID, dryRun),
          () => true,
          3,
        );
      } catch (err) {
        console.warn("Migration failed with error (skipping):", err);
        continue;
      }
    }
  } catch (err) {
    console.error("Migration failed:", err);
    throw err;
  }
};

void main();
