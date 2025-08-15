import { readFileSync } from "fs";
import path from "path";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, Utils, type IContext } from "@core/common";

export type Fields = {
  ID: string;
  property?: string;
};

const ORGID = "0000";

let input: Record<string, any>;
try {
  input = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
} catch (err) {
  console.error("Please provide input.json file with configuration.");
  throw err;
}

const updateMileageRate = async (ctx: IContext) => {
  const fieldsReq = Utils.getLambdaServiceRequest("forms", 3, 0, "GET", "/v3.0/fields", ctx);
  fieldsReq.queryParams = {
    orgid: ORGID,
  };

  const fields: Fields[] = await fieldsReq.send();
  const field = (fields ?? []).find((fld) => fld.property?.includes("reimbursementRate"));
  if (!field) throw new Error("Field not found");

  console.log("Field To Change", { field });

  if (input.dryRun) return;

  const req = Utils.getLambdaServiceRequest("forms", 3, 0, "PUT", "/v3.0/fields/{fieldID}", ctx);
  req.pathParams = {
    fieldID: field.ID,
  };
  req.body = {
    defaultValue: Number(input.newRate),
  };

  await req.send();
};

const go = async () => {
  console.log(`Input: ${JSON.stringify(input)}`);

  const { env, newRate } = input;

  if (env !== "prod" && env !== "stage") {
    throw new Error(`Invalid env. Received ${env}`);
  }

  if (!newRate || Number.isNaN(Number(newRate))) {
    throw new Error(`Invalid newRate. Received ${newRate}`);
  }

  process.env.TSID_ENVIRONMENT = env;
  const params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };
  const ctx = getCtxMock(true, params);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  process.env.DB_ENV = env;
  ctx.alias = "stable";

  try {
    await updateMileageRate(ctx);
    console.log("Update Complete");
  } catch (e) {
    console.error("Mileage Update Failed:", String(e));
  }
};

void go();
