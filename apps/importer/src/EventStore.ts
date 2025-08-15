import type { IContext } from "@core/common";
import { EventStoreV1, type IV1Event } from "@core/dynamodb";

export class EventStore {
  static async project(snapshot: any, events: any[], ctx: IContext): Promise<any> {
    // This function is for writing "snapshots" but we handle that elsewhere so
    // it doesn't actually do anything besides exist to be passed to EventStoreV1.
    return;
  }

  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1("job", "orgID", "EventStore", this.project, ctx);
  }

  static getAlias(ctx?: IContext): string {
    if (!process.env.CID_ALLOW_SNS_REDIRECT || process.env.CID_ALLOW_SNS_REDIRECT !== "true") {
      return "stable";
    }
    // @ts-expect-error TS2322
    return ctx?.alias;
  }

  static createEvent(
    ctx: IContext,
    entityType: string,
    eventType: string,
    orgID: string,
    value: any,
  ) {
    // @ts-expect-error TS2345
    const event = EventStoreV1.createEvent(entityType, eventType, orgID, null, value);
    event.alias = EventStore.getAlias(ctx);
    // @ts-expect-error TS18048
    return ctx.params.eventStoreClient.setKeyColumns(event as IV1Event, event.timeStamp);
  }
}
