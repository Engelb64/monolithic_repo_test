import type { IExpenseSummary } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { EventStoreV1, nullProjector, type EventStoreBase } from "@core/dynamodb";

export class EventStore {
  static ENTITY_TYPE = "expense";

  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1(this.ENTITY_TYPE, "orgID", "EventStore", nullProjector, ctx);
  }

  // eslint-disable-next-line max-params
  static async writeEvent(
    orgID: string,
    eventType: string,
    data: any,
    ctx: IContext,
  ): Promise<void> {
    const eventStore: EventStoreBase<IExpenseSummary> = ctx?.params?.eventStoreClient;
    const event = eventStore.createEvent(eventType, orgID, data);

    await eventStore.writeEvent(event, ctx);
    ctx.logger.info(`wrote eventBus event: ${this.ENTITY_TYPE}.${eventType}`, { orgID, event });
  }
}
