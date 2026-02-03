import { Time, type IContext, type IUser } from "@core/common";
import { EventStoreV1, type IDBEventItem } from "@core/dynamodb";

import {
  ENTITY_TYPE,
  ENV_TTL,
  EVENT_TYPE,
  KEY_NAME,
  MAX_ENTITY_IDS_PER_LOCK_EVENT,
  MAX_LOCK_DURATION_IN_MINUTES,
  MIN_ENTITY_IDS_PER_LOCK_EVENT,
  MIN_LOCK_DURATION_IN_MINUTES,
  MINUTE_IN_MILLIS,
} from "./Constants";

export class EventStore {
  /**
   * Writes an event to the event store.
   * @param event the semaphore event
   * @param ctx Center cloud context
   */
  static async addEvent(event: IDBEventItem, ctx: IContext | any) {
    const eventStore = EventStoreV1.GetEventStore(
      ENTITY_TYPE,
      KEY_NAME,
      // @ts-expect-error this needs to be looked at
      null,
      null,
      ctx,
    );
    await eventStore.writeEvent(event, ctx as any);
  }

  /**
   * Get events since a given period of time.
   * @param orgId the ID of the organization
   * @param timeStamp earliest date & time to query for events
   * @param ctx Center cloud context object
   * @returns an array of zero or more events
   */
  static async getEventsSince(
    orgId: string,
    timeStamp: string,
    ctx: IContext,
  ): Promise<IDBEventItem[]> {
    const eventStore = EventStoreV1.GetEventStore(
      ENTITY_TYPE,
      KEY_NAME,
      // @ts-expect-error this needs to be looked at
      null,
      null,
      ctx,
    );
    const events = await eventStore.getEventsSince(orgId, timeStamp, ctx as any);
    return EventStore.sortAscending(events);
  }

  /**
   * Creates an event with one or more semaphores to be written to the event store.
   * @param user user who wants to lock or unlock the specified entities
   * @param entityType the type of entity to be locked, such as expense or user
   * @param entityIds an array of one or more IDs
   * @param isLocked boolean indicating if the entities are to be locked or unlocked
   * @param ctx Center cloud context object
   * @returns an event with one or more semaphores
   */
  // eslint-disable-next-line max-params
  static createLockStatusChangeEvent(
    user: IUser,
    entityType: string,
    entityIds: string[],
    isLocked: boolean,
    ctx: IContext,
  ): IDBEventItem {
    if (entityIds.length < MIN_ENTITY_IDS_PER_LOCK_EVENT)
      throw new Error("entityIds must contain at least one entity ID.");
    if (entityIds.length > MAX_ENTITY_IDS_PER_LOCK_EVENT)
      throw new Error(
        `Length of entitiyIds must be less than or equal to ${MAX_ENTITY_IDS_PER_LOCK_EVENT}.`,
      );

    const eventStore = EventStoreV1.GetEventStore(
      ENTITY_TYPE,
      KEY_NAME,
      // @ts-expect-error this needs to be looked at
      null,
      null,
      ctx,
    );
    return eventStore.createEvent(
      EVENT_TYPE,
      user.orgID,
      {
        entityIds,
        entityType,
        isLocked,
        key: user.orgID,
        userId: user.ID,
      },
      Time.now(),
    );
  }

  static getTTLMillis(ttlMinutes?: number) {
    let ttl: number | null = null;

    //Looks for TTL value in the CID_SEMAPHORE_TTL environment variable first, since it will be changed the
    //most frequently during debugging.
    //
    //If not value was specified in the CID_SEMAPHORE_TTL environment variable,
    //then check if a TTL was passed as a parameter to this function.
    //If so, then return that value.
    //
    //If no TTL was provided, then return the default.
    //
    if (process.env[ENV_TTL]) {
      ttl = Number.parseInt(process.env[ENV_TTL]);
    } else if (ttlMinutes) {
      ttl = ttlMinutes;
    } else {
      ttl = MAX_LOCK_DURATION_IN_MINUTES;
    }

    if (
      Number.isNaN(ttl) ||
      ttl < MIN_LOCK_DURATION_IN_MINUTES ||
      ttl > MAX_LOCK_DURATION_IN_MINUTES
    ) {
      throw new Error(
        `TTL must be a number between ${MIN_LOCK_DURATION_IN_MINUTES} and ${MAX_LOCK_DURATION_IN_MINUTES}.`,
      );
    }

    return ttl * MINUTE_IN_MILLIS;
  }

  /**
   * Sorts an array of events in ascending order by timeStamp
   * @param events an array of events
   * @returns a sorted array of events
   */
  static sortAscending(events: IDBEventItem[]): IDBEventItem[] {
    return events.sort(function (eventA, eventB) {
      return eventA.timeStamp > eventB.timeStamp ? 1 : -1;
    });
  }
}
