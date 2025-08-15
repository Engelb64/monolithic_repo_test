import type { IContext } from "@core/common";
import { EventStoreV1, type EventStoreBase } from "@core/dynamodb";

import type { IPolicyRuleRecord } from "./rules";

type WriteEventOptions = {
  timeStamp?: string;
};

export class EventStore {
  static ENTITY_TYPE = "rule";

  static project(): Promise<IPolicyRuleRecord> {
    // This function is for writing "snapshots" but we handle that elsewhere so
    // it doesn't actually do anything besides exist to be passed to EventStoreV1.
    // @ts-expect-error TS2322
    return;
  }

  public static createEventStore(ctx?: IContext): EventStore {
    return new EventStoreV1(this.ENTITY_TYPE, "ID", "EventStore", this.project.bind(this), ctx);
  }

  static async writeEvent({
    orgID,
    eventType,
    data,
    ctx,
    skipEvent = false,
    opts,
  }: {
    ctx: IContext;
    data: Partial<IPolicyRuleRecord>;
    eventType: string;
    orgID: string;
    opts?: WriteEventOptions;
    skipEvent?: boolean;
  }): Promise<void> {
    // @ts-expect-error TS18048
    const eventStore: EventStoreBase<IPolicyRuleRecord> = ctx.params.eventStoreClient;
    const event = eventStore.createEvent(eventType, orgID, data, opts?.timeStamp);
    if (skipEvent) (event as any).skip = true;
    await eventStore.writeEvent(event, ctx);
    ctx.logger.verbose(`wrote eventBus event: ${EventStore.ENTITY_TYPE}.${eventType}`, {
      orgID,
      event,
    });
  }
}
