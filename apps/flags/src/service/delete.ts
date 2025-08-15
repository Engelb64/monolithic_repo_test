import type { IContext } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";

import { eventTypes } from "../consts";

const { DELETE } = eventTypes;

async function deleteFlag(orgID: string, flagID: string, ctx: IContext) {
  const event: IDBEventItem = await ctx.params?.eventStoreClient.createEvent(DELETE, orgID, {
    ID: flagID,
    isDeleted: true,
  });

  return ctx.params?.eventStoreClient.writeEvent(event, ctx);
}

export default { deleteFlag };
