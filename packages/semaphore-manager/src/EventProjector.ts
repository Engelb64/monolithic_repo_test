import type { IDBEventItem } from "@core/dynamodb";

import type { Semaphore, SemaphoreEventData, Snapshot } from "./Types";

export class EventProjector {
  /**
   * Converts lockStatus events into a projection of locked entities.
   * @param snapshot the most current snapshot of entity locks for the organization
   * @param events an array of events that have occurred since the snapshot was created
   * @returns an array of objects describing what entity IDs are locked, and by which user.
   */
  static projectEvents(snapshot: Snapshot | undefined, events: IDBEventItem[]): Semaphore[] {
    //If we have a snapshot, but no events since then, then we can just return the projection from the snapshot.
    //No need to do any more processing.
    if (snapshot && events.length < 1) return snapshot.lockedEntities;

    //Build a list of IDs for the locked entities. Then we'll convert that into a lock list.
    //We're going to build a map of entity IDs. As en entity ID is encountered in the event,
    //we add or update the data in the map for the entity with the same ID. This keeps us
    //from pushing and slicing an array, or having to depend on lodash to find elements.
    const entityLockStateMap = new Map<
      string,
      { id: string; isLocked: boolean; lockedByUserId: string }
    >();
    events.forEach((event: IDBEventItem) => {
      const eventData = event.data as SemaphoreEventData;

      eventData.entityIds.forEach((entityId) => {
        entityLockStateMap.set(entityId, {
          id: entityId,
          isLocked: eventData.isLocked,
          lockedByUserId: eventData.userId,
        });
      });
    });

    //Now that we have the full map of entities and their current locked/unlocked state,
    //we can iterate through it and create the final projection.
    const projection: Semaphore[] = [];
    entityLockStateMap.forEach(({ id, lockedByUserId, isLocked }) => {
      if (isLocked) {
        projection.push({
          entityId: id,
          lockedByUserId,
        });
      }
    });

    return projection;
  }
}
