import { CIDError, Time, Utils, type IContext, type Optional } from "@core/common";

import { isRetryableError, type IWriteItem } from "..";
import { EventStoreBase, EventStoreVersion } from "./EventStoreBase";
import type { IDBEventItem, ProjectEventType } from "./types";

export type IV1Event = {
  entityIDTimeStamp: string;
  entityTypeTimeStamp: string;
} & IDBEventItem;

/**
 * This is a standardized ProjectEventType function intended for use by applications
 * that don't write projected snapshots to the EventStore.
 */
export function nullProjector<T>(): Promise<T> {
  return Promise.resolve(null as T);
}

export class EventStoreV1<T = unknown> extends EventStoreBase<T> {
  protected alias = "stable";
  protected readonly snapshotTableName: string | undefined;
  protected projectEvent: ProjectEventType<T>;

  protected getAlias(ctx?: IContext): string {
    // we won't be redirecting sns events by default since we don't want to increase lambda invocations count
    // but when we need to test sns events - we can enable redirect for a given slot
    // if it is disabled, stable will still check event.alias, but won't redirect it
    if (!process.env.CID_ALLOW_SNS_REDIRECT || process.env.CID_ALLOW_SNS_REDIRECT !== "true") {
      return "stable";
    }

    return ctx?.alias || this.alias;
  }

  /** @deprecated Please use an abstraction like a factory via ctx.params or other methodology so this can be mocked. */
  // eslint-disable-next-line max-params
  public static GetEventStore<T>(
    entityType: string,
    keyName: string,
    snapshotTableName: string,
    projectEvent?: ProjectEventType<T>,
    ctx?: IContext,
  ): EventStoreBase<T> {
    return new EventStoreV1<T>(entityType, keyName, snapshotTableName, projectEvent, ctx);
  }

  // eslint-disable-next-line max-params
  public constructor(
    entityType: string,
    keyName: string,
    snapshotTableName?: string,
    projectEvent?: ProjectEventType<T>,
    ctx?: IContext,
  ) {
    super(EventStoreVersion.V1_5, entityType, keyName, "EventStore", ctx);
    if (ctx?.alias) {
      this.alias = ctx.alias;
    }
    this.snapshotTableName = snapshotTableName;
    this.projectEvent = projectEvent ?? nullProjector;
  }

  public migrateEvent(event: IDBEventItem): IV1Event {
    return this.createEvent(
      event.eventType,
      event.key,
      event.data,
      event.timeStamp,
      event.deleteNote,
    );
  }

  // eslint-disable-next-line max-params
  public createEvent(
    eventType: string,
    orgID: string,
    data: Record<string, unknown>,
    timeStamp: string = Time.now(),
    deleteNote?: string,
  ): IV1Event {
    const id = data[this.keyName];
    if (id == null) {
      throw new CIDError(`${this.keyName} haven't been found in data`);
    }
    const event: Omit<IV1Event, "timeStamp" | "entityIDTimeStamp" | "entityTypeTimeStamp"> = {
      key: orgID,
      data,
      entityType: this.entityType,
      eventType,
      alias: this.getAlias(),
      deleteNote,
    };

    return this.setKeyColumns(event, timeStamp);
  }

  /**
   * Ensures that the provided event contains all columns necessary for index
   */
  public setKeyColumns(
    event: Optional<IV1Event, "timeStamp" | "entityIDTimeStamp" | "entityTypeTimeStamp">,
    timeStamp: string = Time.now(),
  ): IV1Event {
    EventStoreBase.setKeyColumns(event, timeStamp, this.keyName);
    return event as IV1Event;
  }

  public async getEventByOrgIDTimeStamp(orgID: string, timeStamp: string): Promise<IV1Event> {
    const events = await this.dbClient.read<IV1Event>(this.eventTableName, {
      indexName: "orgID-entityTypeTimeStamp-index",
      key: {
        orgID,
        entityTypeTimeStamp: `${this.entityType}|${timeStamp}`,
      },
    });

    // @ts-expect-error TS2322
    return events.length > 0 ? events[0] : null;
  }

  // Get all eventType events for the given orgID ordered by timeStamp
  public async getEvents(orgID: string): Promise<IDBEventItem[]> {
    return this.dbClient.read<IDBEventItem>(this.eventTableName, {
      indexName: "orgID-entityTypeTimeStamp-index",
      key: {
        key: orgID,
        entityTypeTimeStamp: {
          begins_with: `${this.entityType}|`,
        },
      },
    });
  }

  public getEventsById(id: string): Promise<IDBEventItem[]> {
    return this.getEventsByIdSince(id, EventStoreBase.minDate);
  }

  public getEventsSince(orgID: string, timeStamp: string): Promise<IDBEventItem[]> {
    return this.dbClient.read<IDBEventItem>(this.eventTableName, {
      indexName: "orgID-entityTypeTimeStamp-index",
      key: {
        key: orgID,
        entityTypeTimeStamp: {
          BETWEEN: [
            `${this.entityType}|${timeStamp}`,
            `${this.entityType}|${EventStoreBase.maxDate}`,
          ],
        },
      },
      filter: {
        timeStamp: { ">": timeStamp },
      },
    });
  }

  public getEventsByIdSince(id: string, timeStamp: string): Promise<IDBEventItem[]> {
    return this.dbClient.read<IDBEventItem>(this.eventTableName, {
      indexName: "entityType-entityIDTimeStamp-index",
      key: {
        entityType: this.entityType,
        entityIDTimeStamp: {
          BETWEEN: [`${id}|${timeStamp}`, `${id}|${EventStoreBase.maxDate}`],
        },
      },
      filter: {
        timeStamp: { ">": timeStamp },
      },
    });
  }

  public async writeEvent(event: IDBEventItem, ctx: IContext): Promise<void> {
    event.alias = this.getAlias(ctx);
    let success = false;
    do {
      try {
        this.setKeyColumns(event as IV1Event, event.timeStamp);
        await this.dbClient.write({
          tableName: this.eventTableName,
          itemToPut: event,
          conditions: {
            timeStamp: undefined,
          },
        });

        success = true;
      } catch (err) {
        if (isRetryableError(err)) {
          const timeStamp = Time.now();
          ctx.logger?.info(
            `ConditionalCheckFailedException for key {${event.key}, ${event.timeStamp}}, retrying with timeStamp = ${timeStamp}`,
            {
              error: CIDError.fromError(err),
              eventKey: event.key,
              eventTimeStamp: event.timeStamp,
              retryTimeStamp: timeStamp,
            },
          );
          this.setKeyColumns(event as IV1Event, timeStamp);
        } else {
          throw err;
        }
      }
    } while (!success);
  }

  public async writeEventAndSnapshot(snapshot: T, event: IDBEventItem, ctx: IContext): Promise<T> {
    // @ts-expect-error TS2345
    const events = await this.writeEventsAndSnapshots(snapshot ? [snapshot] : null, [event], ctx);
    // @ts-expect-error TS2322
    return events.length > 0 ? events[0] : null;
  }

  // Write multiple events and snapshots in the same transaction
  public async writeEventsAndSnapshots(
    snapshots: T[],
    events: IDBEventItem[],
    ctx: IContext,
  ): Promise<T[]> {
    if (!this.snapshotTableName) {
      throw new CIDError(
        "Attempt to call writeEventsAndSnapshots without specifying a snapshotTableName",
        { details: { entityType: this.entityType } },
      );
    }

    // Get the snapshots keyed by their entity id
    const snapshotsByID: Record<string, T> = {};
    if (snapshots) {
      snapshots.forEach((s) => (snapshotsByID[s[this.keyName]] = s));
    }

    // Get the events keyed by entity id. If there are any creates then there's be events without snapshots. It that
    // happens then create a stub snapshot with only the id.
    const eventsByID: Record<string, IV1Event[]> = {};
    let latestEventTimeStamp: string;
    const timeStampsMap: Record<string, boolean> = {};
    const alias = this.getAlias(ctx);
    events.forEach((event) => {
      event.alias = alias;

      const key: string = event.data[this.keyName] as string;
      if (eventsByID[key]) {
        eventsByID[key]!.push(event as IV1Event);
      } else {
        eventsByID[key] = [event as IV1Event];
      }

      // If there is a timeStamp collision, update event timeStamp
      while (timeStampsMap[event.timeStamp]) {
        event.timeStamp = Time.addMilliseconds(event.timeStamp, 1);
      }
      timeStampsMap[event.timeStamp] = true;

      if (!latestEventTimeStamp || latestEventTimeStamp < event.timeStamp) {
        latestEventTimeStamp = event.timeStamp;
      }
      event.immediate = this.entityType;
      if (!snapshotsByID[key]) {
        snapshotsByID[key] = { [this.keyName]: key } as T;
      }
    });

    // Loop through the snapshots, project their events on them and add the appropriate TransactItem(s) to the params.
    // If the underlying original snapshot has a lastEventTimeStamp then add a ConditionalExpression to the TransactItem
    const items: IWriteItem[] = [];
    const updatedSnapshots: T[] = [];
    for (const id in snapshotsByID) {
      const snapshot = snapshotsByID[id];
      if (!snapshot) {
        continue;
      }
      const key = snapshot[this.keyName] as string;
      const snapshotEvents = eventsByID[key];
      let updatedSnapshot: T;
      let lastEventTimeStamp: string;
      if (snapshotEvents) {
        updatedSnapshot = await this.projectEvent(structuredClone(snapshot), snapshotEvents, ctx);
        // @ts-expect-error TS2532
        lastEventTimeStamp = snapshotEvents.at(-1).timeStamp;
      } else {
        updatedSnapshot = structuredClone(snapshot);
        // @ts-expect-error TS2454
        lastEventTimeStamp = latestEventTimeStamp;
      }

      const transactItem: IWriteItem = {
        tableName: this.snapshotTableName,
      };
      if (updatedSnapshot) {
        updatedSnapshot["lastEventTimeStamp"] = lastEventTimeStamp;
        transactItem.itemToPut = updatedSnapshot;
      } else {
        transactItem.keyToDelete = { [this.keyName]: snapshot[this.keyName] };
      }

      if (snapshot["lastEventTimeStamp"]) {
        transactItem.conditions = {
          lastEventTimeStamp: snapshot["lastEventTimeStamp"],
        };
      }

      updatedSnapshots.push(updatedSnapshot);
      items.push(transactItem);
    }

    // Add all the event TransactItems to the params. Since we key on orgID, timeStamp there is the potential for key
    // collisions, so add a ConditionalExpression to make sure a record doesn't already exist with the same key.
    events.forEach((e) => {
      if (e.eventType != "noop") {
        items.push({
          tableName: this.eventTableName,
          itemToPut: e,
          conditions: {
            timeStamp: undefined,
          },
        });
      }
    });

    try {
      await Utils.retry(
        async () => {
          await this.dbClient.write(...items);
        },
        (err) => {
          let retryable = false;
          // If there's TransactionCancelledException then we need to check why. If it's a ConditionalCheckFailed or TransactionConflict then:
          //  * If it's on a snapshot then a concurrent operation updated the before could so we need to throw to the coller to try to retry it.
          //  * If it's on an event then pick new, later timestamps for all the events at and after the conflict to maintain ordering.
          if (isRetryableError(err)) {
            const match = err.message.match(/\[(.*?)\]/);
            const specificErrors = match?.[1] ? match[1].split(", ") : null;
            if (specificErrors === null) {
              ctx.logger.warn(`Unhandled error: ${err.message}`, {
                error: CIDError.fromError(err),
              });
            }
            const eventErrors = specificErrors?.slice(updatedSnapshots.length);
            if (
              specificErrors?.every((error) =>
                [
                  "ConditionalCheckFailed",
                  "TransactionConflict",
                  "TransactionConflictException",
                  "None",
                ].includes(error),
              ) && // Only retriable errors
              specificErrors.slice(0, updatedSnapshots.length).every((error) => error === "None") && // No snapshot errors
              eventErrors.some((error) => error !== "None") // There are some event errors
            ) {
              // There was a failure writing the event, we should retry
              ctx.logger?.warn("TimeStamp collision in Event Store! Retrying...", {
                error: CIDError.fromError(err),
              });

              items.slice(updatedSnapshots.length).forEach((e, i) => {
                const error = eventErrors[i];
                if (error && error !== "None") {
                  // Specific event needs timestamp updated
                  const event = e.itemToPut as IV1Event;
                  event.timeStamp = Time.addMilliseconds(event.timeStamp, 1);
                  // If there is a timeStamp collision update event timeStamp
                  while (timeStampsMap[event.timeStamp]) {
                    event.timeStamp = Time.addMilliseconds(event.timeStamp, 1);
                  }
                  this.setKeyColumns(event, event.timeStamp);
                  timeStampsMap[event.timeStamp] = true;
                }
              });

              retryable = true;
            }
          }
          return retryable;
        },
      );

      return updatedSnapshots;
    } catch (err) {
      ctx.logger?.error("Unable to writeEventAndSnapshot", {
        error: CIDError.fromError(err),
        entityType: this.entityType,
      });
      ctx.logger?.verbose("Unable to write items", {
        items,
        entityType: this.entityType,
      });
      throw err;
    }
  }

  public async writeEvents(events: IDBEventItem[], ctx: IContext): Promise<void> {
    const timestampsMap: Record<string, boolean> = {};
    const alias = this.getAlias(ctx);
    const items: IWriteItem[] = [];
    events.forEach((event) => {
      if (event.eventType != "noop") {
        event.alias = alias;
        while (timestampsMap[event.timeStamp]) {
          event.timeStamp = Time.addMilliseconds(event.timeStamp, 1);
        }
        timestampsMap[event.timeStamp] = true;

        items.push({
          tableName: this.eventTableName,
          itemToPut: event,
          conditions: {
            timeStamp: undefined,
          },
        });
      }
    });

    const chunks: IWriteItem[][] = [];
    while (items.length > 0) {
      chunks.push(items.splice(0, 24));
    }
    try {
      for (const chunk of chunks) {
        await Utils.retry(
          async () => {
            await this.dbClient.write(...chunk);
          },
          (err) => {
            let retryable = false;
            // If there's TransactionCancelledException then we need to check why. If it's a ConditionalCheckFailed or TransactionConflict then:
            //  * If it's on a snapshot then a concurrent operation updated the before could so we need to throw to the coller to try to retry it.
            //  * If it's on an event then pick new, later timestamps for all the events at and after the conflict to maintain ordering.
            if (isRetryableError(err)) {
              const match = err.message.match(/\[(.*?)\]/);
              const specificErrors = match?.[1]?.split(", ");
              if (!specificErrors) {
                ctx.logger.warn(`Unhandled error: ${err.message}`, err);
              } else if (specificErrors.some((error) => error !== "None")) {
                // There was a failure writing the event, we should retry
                ctx.logger?.warn("TimeStamp collision in Event Store! Retrying...");

                chunk.forEach((e, i) => {
                  const error = specificErrors[i];
                  if (error && error !== "None") {
                    // Specific event needs timestamp updated
                    const event = e.itemToPut as IV1Event;
                    event.timeStamp = Time.addMilliseconds(event.timeStamp, 1);
                    // If there is a timeStamp collision update event timeStamp
                    while (timestampsMap[event.timeStamp]) {
                      event.timeStamp = Time.addMilliseconds(event.timeStamp, 1);
                    }
                    this.setKeyColumns(event, event.timeStamp);
                    timestampsMap[event.timeStamp] = true;
                  }
                });

                retryable = true;
              }
            }
            return retryable;
          },
        );
      }
    } catch (error) {
      ctx.logger?.error("Unable to writeEventAndSnapshot", { error });
      ctx.logger?.verbose("Unable to write items", { items });
      throw error;
    }
  }
}
