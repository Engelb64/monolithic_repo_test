import type { IContext } from "@core/common";
import { getEventStore, type IDBEventItem } from "@core/dynamodb";

import { eventTypes } from "../consts";

type UpsertGeneralLedgerAccountInput = {
  code: string;
  connectorID: string;
  connectorTypeCode: string;
  externalID: string;
  name: string;
  orgID: string;
  glAccountID?: string;
};

export async function upsertGeneralLedgerAccount(
  ctx: IContext,
  {
    orgID,
    glAccountID,
    externalID,
    name,
    code,
    connectorID,
    connectorTypeCode,
  }: UpsertGeneralLedgerAccountInput,
) {
  const eventStore = getEventStore(ctx);
  const event: IDBEventItem = eventStore.createEvent(eventTypes.UPSERT, orgID, {
    ID: glAccountID,
    orgID,
    externalID,
    connectorID,
    connectorTypeCode,
    name,
    code,
    isDeleted: false,
  });

  await eventStore.writeEvent(event, ctx);
}
