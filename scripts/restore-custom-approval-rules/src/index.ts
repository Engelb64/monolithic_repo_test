import { error, log } from "console";
import { readFileSync } from "fs";
import path from "path";

import { Policies } from "@core/center-sdk";
import type { IContext } from "@core/common";

import { setupCtx } from "./dependencies";
import { inputSchema } from "./schemas";

const restoreRuleByID = async (ctx: IContext, ruleID: string, orgID: string): Promise<void> => {
  try {
    await Policies.restoreRule(ctx, ruleID, orgID);
  } catch (err) {
    error(`Failed to restore rule ${ruleID}.`, err);
    throw err;
  }
};

const main = async (): Promise<void> => {
  let inputJSON: Record<string, any>;
  try {
    inputJSON = JSON.parse(readFileSync(path.resolve(__dirname, "../input/input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }

  const input = inputSchema.parse(inputJSON);
  const ctx = setupCtx(input);
  log("Environment", ctx.env);
  try {
    log("Restoring custom approval rules...");
    for (const ruleID of input.ruleIDs) {
      await restoreRuleByID(ctx, ruleID, input.orgID);
    }
    log("Restore Completed");
  } catch (err) {
    error("Failed to restore custom approval rules", err);
  }
};

void main();
