import { readFileSync } from "fs";
import path from "path";

import { Utils, type IContext } from "@core/common";

import { setupContext } from "./dependencies";
import Fetch from "./fetch";
import { inputSchema } from "./schemas";
import type { User } from "./types";

const main = async (): Promise<void> => {
  let inputJSON: Record<string, any>;
  try {
    inputJSON = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }

  const scriptInput = inputSchema.parse(inputJSON);
  const ctx = setupContext(scriptInput);

  for await (const organization of Fetch.organizations(ctx, scriptInput)) {
    try {
      ctx.logger.set("requestid", organization.ID);
      ctx.logger.info(`Processing organization '${organization.name}'`);

      const travelArrangers = await Fetch.travelArrangers(ctx, organization.ID);

      ctx.logger.info(`Got ${travelArrangers.length} travel arrangers `);

      for (const travelArranger of travelArrangers) {
        await syncTravelArranger(ctx, travelArranger, organization.ID);
      }
    } catch (error) {
      ctx.logger.error(`Error processing organization '${organization.name}'`, { error });
    } finally {
      ctx.logger.info(`Organization '${organization.name}' processed`);
    }
  }
};

const syncTravelArranger = async (ctx: IContext, travelArranger: User, orgID: string) => {
  try {
    ctx.logger.info(`Syncing travel arranger '${travelArranger.ID}'`);

    const request = Utils.getLambdaServiceRequest(
      "travel",
      3,
      0,
      "POST",
      "/v3.0/tmc/travelarranger/sync",
      ctx,
      {
        httpOptions: {
          timeout: 60000,
        },
      },
    );

    request.queryParams = { orgid: orgID };
    request.body = {
      user: travelArranger,
      spotnanaUserID: travelArranger.integrationInfo?.spotnana.externalID,
    };

    await request.send();
  } catch (error) {
    ctx.logger.error(`Error syncing travel arranger '${travelArranger.ID}'`, { error });
  }
};

void main();
