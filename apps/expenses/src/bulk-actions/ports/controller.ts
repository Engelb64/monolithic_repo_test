import type { IContext } from "@core/common";
import type { SemaphoreEventData } from "@core/semaphore-manager";

import type { BulkActionInfoUpdateRequest } from "../controllers/bulkActionInfoUpdate";
import type { SemaphoreAction } from "../handlers/semaphoreUpdate";
import type { BulkActionInfo, DbEventName } from "../types";

/**
 * `IController` interface represents the primary contract for controllers
 * handling various actions related to `BulkActionInfo`.
 */
export type IController = {
  /**
   * Processes changes in the `BulkActionInfo` database stream.
   *
   * @param {DbEventName} event - The type of event that can occur (ex. 'INSERT').
   * @param {BulkActionInfo} newImage - The new image of the `BulkActionInfo` after the change.
   * @param {BulkActionInfo} oldImage - The old image of the `BulkActionInfo` before the change.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  bulkActionInfoDBStream: (
    event: DbEventName,
    newImage?: BulkActionInfo,
    oldImage?: BulkActionInfo,
  ) => Promise<void>;

  /**
   * Updates `BulkActionInfo` using provided data in the event.
   *
   * @param {BulkActionInfoUpdateRequest} event - The BulkActionInfo update request.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  bulkActionInfoUpdate: (event: BulkActionInfoUpdateRequest) => Promise<void>;

  /**
   * Sends real-time notifications for `BulkActionInfo` changes.
   *
   * @param {string} orgId - The organization ID.
   * @param {BulkActionInfo | SemaphoreEventData} message - The message of Union type, which represents BulkActionInfo or SemaphoreEventData.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  bulkActionRealtimeNotifier: (
    orgId: string,
    slot: string,
    message: BulkActionInfo | SemaphoreEventData,
  ) => Promise<void>;

  /**
   * Updates the semaphore data for a specific `BulkActionInfo`.
   *
   * @param {BulkActionInfo} bulkActionInfo - The `BulkActionInfo` for whi
   * ch the semaphore needs to be updated.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  semaphoreUpdate: (ctx: IContext, entities: string[], action: SemaphoreAction) => Promise<void>;
};
