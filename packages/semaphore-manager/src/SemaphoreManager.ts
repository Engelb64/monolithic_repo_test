import type { IContext } from "@core/common";

import { EventProjector } from "./EventProjector";
import { EventStore } from "./EventStore";
import { Snapshotter } from "./Snapshotter";
import type { EntityType, Semaphore } from "./Types";

export class SemaphoreManager {
  ctx?: IContext;
  entityType?: string;
  semaphores: Semaphore[] = [];

  /**
   * Constructor
   * @param entityType the name of the entity type to be locked or unlocked.
   * @param ctx Center cloud context
   */
  constructor(entityType: EntityType, ctx: IContext) {
    this.entityType = entityType;
    this.ctx = ctx;
  }

  /**
   * Finds a semaphore for the given entity from the projection.
   * @param entityId the ID of the entity
   * @returns a semaphore if found, otherwise null
   */
  findSemaphore(entityId: string): Semaphore {
    // @ts-expect-error this needs to be looked at as it does not match signature
    return this.semaphores.find((semaphore) => {
      return semaphore.entityId === entityId;
    });
  }

  /**
   * Splits the array of entity IDs into an array of locked entities, and an array of unlocked entities.
   * @param entityIds an array of entity IDs to split.
   * @returns an object containing two arrays of entity IDs, separated by whether they are locked or unlocked
   */
  getLockState(entityIds: string[]): { locked: string[]; unlocked: string[] } {
    const idsOfLockedEntities: string[] = [];
    const idsOfUnlockedEntities: string[] = [];
    entityIds.forEach((entityId) => {
      const semaphore = this.findSemaphore(entityId);
      if (semaphore) idsOfLockedEntities.push(entityId);
      else idsOfUnlockedEntities.push(entityId);
    });

    return {
      locked: idsOfLockedEntities,
      unlocked: idsOfUnlockedEntities,
    };
  }

  /**
   * Loads all active semaphores from the event store.
   * @returns a projection of all active semaphores
   */
  /* istanbul ignore next */
  async loadSemaphores(ttlMinutes?: number): Promise<Semaphore[]> {
    const ttlMillis = EventStore.getTTLMillis(ttlMinutes);
    const since = new Date(Date.now() - ttlMillis).toISOString();

    this.ctx?.logger.verbose(
      `Getting semaphore events created on or after ${since} from event store.`,
    );

    const [snapshot, events] = await Promise.all([
      // @ts-expect-error this needs to be looked at
      Snapshotter.get(this.ctx.user.orgID, this.ctx),
      // @ts-expect-error this needs to be looked at
      EventStore.getEventsSince(this.ctx.user.orgID, since, this.ctx),
    ]);

    this.ctx?.logger.verbose(`${events.length} events returned`);

    //We're caching the semaphores to make the findSemaphore() method a little easier to use,
    //and also returning them so the consumer can use the array of semaphores of other use cases,
    //such as managing the user interface.
    this.semaphores = EventProjector.projectEvents(snapshot, events);

    return this.semaphores;
  }

  /**
   * Locks the entities with the specified IDs.
   * @param entityIds
   */
  /* istanbul ignore next */
  async lock(entityIds: string[]) {
    const event = EventStore.createLockStatusChangeEvent(
      // @ts-expect-error this needs to be looked at
      this.ctx.user,
      // @ts-expect-error this needs to be looked at
      this.entityType,
      entityIds,
      true,
      this.ctx,
    );
    await EventStore.addEvent(event, this.ctx);
  }

  /**
   * Unlocks the entities with the specified IDs.
   * @param entityIds
   */
  /* istanbul ignore next */
  async unlock(entityIds: string[]) {
    const event = EventStore.createLockStatusChangeEvent(
      // @ts-expect-error this needs to be looked at
      this.ctx.user,
      // @ts-expect-error this needs to be looked at
      this.entityType,
      entityIds,
      false,
      this.ctx,
    );
    await EventStore.addEvent(event, this.ctx);
  }
}
