import { readFileSync } from "fs";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils, type IContext } from "@core/common";

import path = require("path");

const DELAY = 400;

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
  console.log(JSON.stringify(response));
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

    const { orgIDs, dryRun } = migrationParams;

    console.table(orgIDs);

    for (const orgID of orgIDs) {
      await Utils.wait(DELAY);
      const response = await migrateRefreshListFields(ctx, orgID, dryRun);
      console.log(response);
    }
  } catch (err) {
    console.log("Migration failed:", err);
    console.error("Migration failed:", err);
    throw err;
  }
};

void main();
