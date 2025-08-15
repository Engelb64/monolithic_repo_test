import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";

import { UtilsService } from "@core/center-sdk";
import { getCtx, loadConfig, Services, type IContext } from "@core/common";

import { CenterLogger, type ILogger } from "../../packages/logger/src";
import packageJSON from "./package.json";

const setup = (env: string) => {
  const logger: ILogger = new CenterLogger(packageJSON.name, packageJSON.version);
  const ctx: IContext = getCtx(undefined, logger, loadConfig(env), {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  });
  ctx.env = env;
  process.env.DB_ENV = env;

  return ctx;
};

export async function updateToggles(
  ctx: IContext,
  { orgID, isEnabled, toggles }: { isEnabled: boolean; orgID: string; toggles: string[] },
): Promise<void> {
  for (const toggle of toggles) {
    await UtilsService.toggleOrgToggle(ctx, { orgID, toggleID: toggle, enabled: isEnabled });
  }
}

const main = async function () {
  let input: { env: string; isEnabled: boolean; orgIDs: string[]; toggles: string[] };
  try {
    input = JSON.parse(readFileSync(path.resolve(__dirname, "../input/input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }

  const { orgIDs, isEnabled, toggles, env } = input;

  const ctx = setup(env);

  for (const orgID of orgIDs) {
    fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
    ctx.user.orgID = orgID;

    try {
      await updateToggles(ctx, { orgID, isEnabled, toggles });
      fileLogger.logger(
        `Feature toggles have been ${isEnabled ? "enabled" : "disabled"} for ${orgID}`,
      );
    } catch {
      fileLogger.logger(`Error toggling feature toggles for ${orgID} org`);
    }
  }
  fileLogger.logger("----Migration finished----");

  return;
};

void main();
