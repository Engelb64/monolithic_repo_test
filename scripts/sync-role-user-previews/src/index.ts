import { readFileSync } from "fs";
import path from "path";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

import { CIDError } from "@core/common";

import { createContext } from "./context";
import { syncRoleUserPreviews } from "./processor";
import { ScriptInputSchema } from "./schemas";

const main = async () => {
  let inputJSON: Record<string, any>;
  try {
    inputJSON = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }

  const scriptInput = ScriptInputSchema.parse(inputJSON);
  const ctx = createContext(scriptInput);

  const docClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region: ctx.config.region }));

  try {
    await syncRoleUserPreviews(scriptInput, ctx, docClient);
  } catch (error) {
    ctx.logger.error("Error syncing role user previews", {
      error: CIDError.exposeErrorProperties(error),
    });
  }
};

void main();
