import _ from "lodash";

import { Utils, type IContext } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";
import { ApiResponse } from "@core/service";

import flagsMasterData from "../FlagsMasterData.json";
import { FlagsProjector } from "../FlagsProjector";
import { type IFlag } from "../types/api/Flag";
import Upsert from "./upsert";

async function createDefaultFlagsForOrg(orgID: string, ctx: IContext) {
  for (const partialFlag of flagsMasterData) {
    const flag = { ...partialFlag, ID: Utils.newID() } as IFlag;
    await Upsert.upsertFlag(orgID, flag, ctx);
  }
}

async function getFlags(orgID: string, ctx: IContext) {
  const events: IDBEventItem[] = await ctx.params?.eventStoreClient.getEvents(orgID);
  const projector = new FlagsProjector(ctx);
  const projection = await projector.project({}, events);

  return Object.values(projection) as IFlag[];
}

async function readFlagsCollection(orgID: string, ctx: IContext) {
  try {
    const flags: IFlag[] = await getFlags(orgID, ctx);

    const unDeletedFlags = _.filter(flags, (flag) => {
      return flag.isDeleted !== true;
    });
    if (!unDeletedFlags.length) {
      ctx.logger.info("No flags found. Creating default flags.");
      await createDefaultFlagsForOrg(orgID, ctx);
      const defaultFlags = await getFlags(orgID, ctx);

      ctx.logger.info("Return default flags", defaultFlags);
      return defaultFlags;
    }

    return flags;
  } catch (err) {
    ctx.logger.error(`Error projecting Flags for org ${orgID}`, err);
    throw err;
  }
}

async function readFlag(orgID: string, flagID: string, ctx: IContext) {
  try {
    const flags = await getFlags(orgID, ctx);
    const flag: IFlag | undefined = flags.find((f) => f.ID === flagID && !f.isDeleted);

    if (!flag) {
      ctx.logger.error(`Flag not found for ID ${flagID} in org ${orgID}`);
      throw ApiResponse.notFound();
    }

    return flag;
  } catch (err) {
    ctx.logger.error(`Error projecting Flags for org ${orgID}`, err);
    throw err;
  }
}

export default { readFlagsCollection, readFlag };
