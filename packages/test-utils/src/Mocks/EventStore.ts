import { Time, type IContext } from "@core/common";
import {
  EventStoreV1,
  type EventStoreBase,
  type IDBEventItem,
  type IV1Event,
  type ProjectEventType,
} from "@core/dynamodb";

export class MockEventStoreV1<T = unknown> extends EventStoreV1<T> {
  /** List of events written to this mock (to be accessed by unit tests) */
  public events: IV1Event[];

  public static createEventStore<T>(entityType: string, ctx?: IContext): EventStoreBase<T> {
    return new MockEventStoreV1<T>(entityType, "orgID", undefined, undefined, ctx);
  }

  // eslint-disable-next-line max-params
  public constructor(
    entityType: string,
    keyName: string,
    snapshotTableName?: string,
    projectEvent?: ProjectEventType<T>,
    ctx?: IContext,
  ) {
    super(entityType, keyName, snapshotTableName, projectEvent, ctx);
    this.events = [];
  }

  /** @deprecated The un-mocked version of this method is only used by expenses service. We should not add more. */
  public migrateEvent(): IV1Event {
    throw new Error(
      "MockEventStore is not intended to replicate migrateEvent. Use a vitest mock instead.",
    );
  }

  public getEventByOrgIDTimeStamp(orgID: string, timeStamp: string): Promise<IV1Event> {
    const event = this.events.find(
      (e) => e.orgID == orgID && e.entityTypeTimeStamp == `${this.entityType}|${timeStamp}`,
    );
    // @ts-expect-error TS2322
    return Promise.resolve(event ?? null);
  }

  /**
   * Get all eventType events for the given orgID ordered by timeStamp.
   */
  public getEvents(orgID: string): Promise<IDBEventItem[]> {
    const events = this.events.filter((e) => (e.orgID && e.orgID == orgID) || e.key == orgID);
    return Promise.resolve(events);
  }

  public async getEventsByType(orgID: string, entityType: string): Promise<IDBEventItem[]> {
    const events = await this.getEvents(orgID);
    return events.filter((e) => e.entityTypeTimeStamp?.startsWith(entityType ?? this.entityType));
  }

  public getEventsById(_id: string): Promise<IDBEventItem[]> {
    throw new Error("Not Implemented (yet?) in this mock");
  }

  public getEventsSince(_orgID: string, _timeStamp: string): Promise<IDBEventItem[]> {
    throw new Error("Not Implemented (yet?) in this mock");
  }

  public getEventsByIdSince(_id: string, _timeStamp: string): Promise<IDBEventItem[]> {
    throw new Error("Not Implemented (yet?) in this mock");
  }

  public writeEvent(event: IDBEventItem, _ctx: IContext): Promise<void> {
    this.events.push(this.setKeyColumns(event, event.timeStamp));
    return Promise.resolve();
  }

  /** @deprecated The un-mocked version of this method is only used by expenses service. We should not add more. */
  public writeEventsAndSnapshots(
    _snapshots: T[],

    _events: IDBEventItem[],

    _ctx: IContext,
  ): Promise<T[]> {
    throw new Error(
      "MockEventStore is not intended to replicate writeEventsAndSnapshots. Use a vitest mock instead.",
    );
  }

  public async writeEvents(events: IDBEventItem[], ctx: IContext): Promise<void> {
    const alias = this.getAlias();
    const timestampsMap: Record<string, boolean> = {};
    for (const event of events) {
      if (event.eventType != "noop") {
        event.alias = alias;
        while (timestampsMap[event.timeStamp]) {
          event.timeStamp = Time.addMilliseconds(event.timeStamp, 1);
        }
        timestampsMap[event.timeStamp] = true;
        await this.writeEvent(event, ctx);
      }
    }
  }
}
