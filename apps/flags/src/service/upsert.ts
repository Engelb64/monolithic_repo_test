import type { IContext } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";

import { eventTypes } from "../consts";
import { type IFlag } from "../types/api/Flag";

const { UPSERT } = eventTypes;

async function upsertFlag(orgID: string, flag: IFlag, ctx: IContext) {
  const event: IDBEventItem = await ctx.params?.eventStoreClient.createEvent(UPSERT, orgID, flag);

  return ctx.params?.eventStoreClient.writeEvent(event, ctx);
}

export default { upsertFlag };
