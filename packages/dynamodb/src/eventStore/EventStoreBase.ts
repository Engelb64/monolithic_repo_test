import { Time, type IContext, type Optional } from "@core/common";

import type { IDBClient } from "../types";
import type { IDBEventItem } from "./types";

export enum EventStoreVersion {
  V1_5 = "1.5",
}

export abstract class EventStoreBase<T> {
  public static readonly minDate: string = new Date(1970, 1, 1).toISOString();
  public static readonly maxDate: string = "9999-12-30T23:59:59.999Z";

  // Is the event immediate consistency for this eventType
  // Legacy: entity.immediate used to be boolean valued, but since some entityTypes are handled by multiple services
  //         it was changes to be string valued where the value is the entityType of the service that processed the
  //         event immediately
  public isImmediate(event: IDBEventItem): boolean {
    return EventStoreBase.isImmediate(event, this.entityType);
  }

  public static isImmediate(event: IDBEventItem, entityType: string): boolean {
    const { immediate } = event;
    return immediate === true || immediate === entityType;
  }

  public readonly version: EventStoreVersion;

  protected entityType: string;
  protected readonly eventTableName: string;
  // @ts-expect-error TS2564
  protected dbClient: IDBClient;
  protected keyName: string;

  // eslint-disable-next-line max-params
  constructor(
    version: EventStoreVersion,
    entityType: string,
    keyName: string,
    eventStoreTableName: string,
    ctx?: IContext,
  ) {
    this.version = version;
    this.entityType = entityType;
    this.keyName = keyName;
    this.eventTableName = eventStoreTableName;

    if (ctx) {
      this.setCtx(ctx);
    }
  }

  // We want to use setCtx so that the ctx.params.dbClient from the runtime invocation is also passed to EventStoreBase
  public setCtx(ctx: IContext) {
    this.dbClient = ctx.params!.dbClient as IDBClient;
    ctx.logger?.verbose(
      `Event Store is ${this.eventTableName}, snapshot table is ${
        // @ts-expect-error TS2399
        this.snapshotTableName ?? "<not defined>"
      }.`,
    );
  }

  // eslint-disable-next-line max-params
  static createEvent(
    entityType: string,
    eventType: string,
    orgID: string,
    entityID: string,
    data: Record<string, unknown>,
    timeStamp?: string,
    deleteNote?: string,
  ): IDBEventItem {
    // Timestamp must exist
    const eventTimeStamp = timeStamp || Time.now();
    return {
      data,
      entityType,
      eventType,
      key: orgID,
      timeStamp: eventTimeStamp,
      deleteNote,
      entityIDTimeStamp: `${entityID}|${eventTimeStamp}`,
      entityTypeTimeStamp: `${entityType}|${eventTimeStamp}`,
    };
  }

  /**
   * Ensures that the provided event contains all columns necessary for index
   */
  static setKeyColumns<T extends object>(
    event: Optional<IDBEventItem<T>, "timeStamp">,
    timeStamp: string = Time.now(),
    idName: keyof T,
  ) {
    event.timeStamp = timeStamp;
    event.entityIDTimeStamp = `${event.data[idName] as string}|${timeStamp}`;
    event.entityTypeTimeStamp = `${event.entityType}|${timeStamp}`;
  }

  public abstract createEvent(
    eventType: string,
    orgID: string,
    data: unknown,
    timeStamp?: string,
    deleteNote?: string,
  ): IDBEventItem;

  public abstract getEvents(orgID: string, ctx: IContext): Promise<IDBEventItem[]>;
  public abstract getEventsByIdSince(
    id: string,
    timeStamp: string,
    ctx: IContext,
  ): Promise<IDBEventItem[]>;

  public abstract getEventByOrgIDTimeStamp(
    orgID: string,
    timeStamp: string,
    ctx: IContext,
  ): Promise<IDBEventItem>;

  public abstract getEventsSince(
    orgID: string,
    timeStamp: string,
    ctx: IContext,
  ): Promise<IDBEventItem[]>;

  public abstract migrateEvent(event: IDBEventItem): IDBEventItem;
  public abstract writeEvent(event: IDBEventItem, ctx: IContext): Promise<void>;
  public abstract writeEventAndSnapshot(
    snapshot: T,
    event: IDBEventItem,
    ctx: IContext,
  ): Promise<T>;

  public abstract writeEventsAndSnapshots(
    snapshots: T[],
    events: IDBEventItem[],
    ctx: IContext,
  ): Promise<T[]>;

  public abstract writeEvents(events: IDBEventItem[], ctx: IContext): Promise<void>;
}
