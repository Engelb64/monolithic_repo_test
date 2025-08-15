import type { IContext } from "@core/common";
import { getEventStore } from "@core/dynamodb";

import { eventTypes } from "../consts";

const { DELETE } = eventTypes;

export async function deleteGeneralLedgerAccount(
  orgID: string,
  glAccountID: string,
  ctx: IContext,
): Promise<void> {
  const eventStore = getEventStore(ctx);
  const event = eventStore.createEvent(DELETE, orgID, {
    ID: glAccountID,
    isDeleted: true,
  });

  await eventStore.writeEvent(event, ctx);
}
