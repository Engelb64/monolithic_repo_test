import { type IContext } from "@core/common";
import { EventStoreBase, EventStoreV1 } from "@core/dynamodb";

export type CardEventTypes =
  | "addCard"
  | "isPendingClose"
  | "issueCard"
  | "replaceDamagedCard"
  | "replaceExpiredCard"
  | "replaceLostOrStolenCard"
  | "updateCardStatus"
  | "updateProfile";

/** a type to ensure event data has an id (and isn't a promise) */
type IEventData = {
  [key: string]: unknown;
  ID: string;
};

export function createEventStore(ctx?: IContext): EventStoreV1 {
  return new EventStoreV1(
    "override-entityType-in-writeEvent-methods",
    "orgID",
    undefined,
    undefined,
    ctx,
  );
}

/**
 * Not exported. Use the type-specific versions instead to ensure type/value consistency.
 */
async function writeEvent(
  ctx: IContext,
  {
    orgID,
    entityType,
    eventType,
    data,
    skipEvent,
  }: {
    data: IEventData;
    entityType: string;
    eventType: string;
    orgID: string;
    skipEvent?: boolean;
  },
): Promise<void> {
  try {
    const event = EventStoreBase.createEvent(entityType, eventType, orgID, data.ID, data);
    if (skipEvent) {
      event.skip = true;
    }

    const eventStore: EventStoreV1 = ctx.params!.eventStoreClient as EventStoreV1;
    await eventStore.writeEvent(event, ctx);
    ctx.logger.verbose(`wrote eventBus event: ${event.entityType}.${event.eventType}`, {
      orgID,
      event,
    });
  } catch (err) {
    ctx.logger.error("writeEvent: Failed to update event store.", { error: err });
    throw err;
  }
}

export async function writeCardEvent(
  ctx: IContext,
  params: {
    data: IEventData;
    eventType: CardEventTypes;
    orgID: string;
    skipEvent?: boolean;
  },
): Promise<void> {
  await writeEvent(ctx, { ...params, entityType: "card" });
}

export async function writeUserEvent(
  ctx: IContext,
  params: {
    data: IEventData;
    eventType: "cardOrderingStatus";
    orgID: string;
    skipEvent?: boolean;
  },
): Promise<void> {
  await writeEvent(ctx, { ...params, entityType: "user" });
}
