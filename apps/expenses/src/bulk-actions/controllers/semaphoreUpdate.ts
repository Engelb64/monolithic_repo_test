import type { IContext } from "@core/common";

import { SemaphoreAction } from "../handlers/semaphoreUpdate";
import type { BulkActionsController } from "./base";

/**
 * Factory function to create a semaphore update handler for a list of entities based on the specified action.
 *
 * @param controller - An instance of `BulkActionsController` that manages semaphore state updates.
 * @returns A function that takes an array of entities and an action (`SemaphoreAction`) to lock or unlock their semaphores.
 *
 * @example
 * // To lock semaphores for entities
 * semaphoreUpdateFunc(controller)(['entity1', 'entity2'], SemaphoreAction.LOCK);
 *
 * @example
 * // To unlock semaphores for entities
 * semaphoreUpdateFunc(controller)(['entity1', 'entity2'], SemaphoreAction.UNLOCK);
 */
export const semaphoreUpdateFunc =
  (controller: BulkActionsController) =>
  async (ctx: IContext, entities: string[], action: SemaphoreAction): Promise<void> => {
    // @ts-expect-error TS18048
    controller.semaphoreGateway.setContext(ctx);

    switch (action) {
      case SemaphoreAction.LOCK:
        // Attempts to lock the semaphores associated with the provided entities.
        // @ts-expect-error TS18048
        await controller.semaphoreGateway.lock(entities);
        break;
      case SemaphoreAction.UNLOCK:
        // Attempts to unlock the semaphores associated with the provided entities.
        // @ts-expect-error TS18048
        await controller.semaphoreGateway.unlock(entities);
        break;
    }
  };
