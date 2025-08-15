import type { IContext } from "@core/common";
import { SemaphoreManager, type EntityType } from "@core/semaphore-manager";

import type { ISemaphoreManagerGateway } from "../../ports/gateway";

export const ContextNotSetError = new Error(
  "client not instantiated - call `setContext` to instantiate",
);

// Dependencies required for SemaphoreManagerGateway
export type SemaphoreManagerGatewayDependencies = {
  entityType: EntityType; // The type of entity
};

/**
 * SemaphoreManagerGateway class
 * Implements the ISemaphoreManagerGateway interface
 */
export class SemaphoreManagerGateway implements ISemaphoreManagerGateway {
  private entityType: EntityType; // The type of entity
  // @ts-expect-error TS2564
  private client: SemaphoreManager; // SemaphoreManager client

  /**
   * SemaphoreManagerGateway constructor
   * @param {SemaphoreManagerGatewayDependencies} deps - The dependencies required
   */
  constructor(deps: SemaphoreManagerGatewayDependencies) {
    const { entityType } = deps;

    this.entityType = entityType;
  }

  // Method to find a semaphore
  findSemaphore: typeof this.client.findSemaphore = (...args) => {
    if (!this.client) {
      throw ContextNotSetError;
    }

    return this.client.findSemaphore(...args);
  };

  // Method to load semaphores
  loadSemaphores: typeof this.client.loadSemaphores = (...args) => {
    if (!this.client) {
      throw ContextNotSetError;
    }

    return this.client.loadSemaphores(...args);
  };

  // Method to lock a semaphore
  lock: typeof this.client.lock = (...args) => {
    if (!this.client) {
      throw ContextNotSetError;
    }

    return this.client.lock(...args);
  };

  // Method to unlock a semaphore
  unlock: typeof this.client.unlock = (...args) => {
    if (!this.client) {
      throw ContextNotSetError;
    }

    return this.client.unlock(...args);
  };

  /**
   * Method to set the context and instantiate the client
   * @param {IContext} ctx - The context to set
   */
  setContext: (ctx: IContext) => void = (ctx: IContext) => {
    this.client = new SemaphoreManager(this.entityType, ctx);
  };
}
