import type { BulkActionsEntityState, BulkActionsInfoStatus } from "../types";
import type { BulkActionsController } from "./base";

/**
 * Event structure received by the Lambda function for updating bulk action information.
 *
 * @interface
 * @property {string} id - The unique identifier for the bulk action.
 * @property {string} userID - The identifier for the user who updated the bulk action.
 * @property {string} orgID - The identifier for the organization within which the bulk action takes place.
 * @property {BulkActionsInfoStatus} status - A status of Bulk Action.
 * @property {Record<string, BulkActionsEntityState>} entities - A record of entity key-value pairs associated with the bulk action.
 */
export type BulkActionInfoUpdateRequest = {
  ID: string;
  entities: Record<string, BulkActionsEntityState>;
  orgID: string;
  status: BulkActionsInfoStatus;
  userID: string;
};

/**
 * Factory function to create a handler for updating Bulk Action information.
 *
 * This function returns a higher-order function that encapsulates the `BulkActionsController` instance.
 * The returned function is specifically tailored to handle `BulkActionInfoUpdateRequest` objects, which
 * are expected to carry all necessary information to perform an update operation on Bulk Action entities.
 *
 * @param controller - An instance of the `BulkActionsController` that encapsulates
 *                                             the dependencies and functionalities required to update the
 *                                             Bulk Action information, including access to the appropriate
 *                                             database repository methods.
 * @returns A function that accepts a `BulkActionInfoUpdateRequest` object as a parameter and
 *                     returns a Promise, which resolves to void upon successful execution of the update
 *                     operation or throws an error if the update fails.
 *
 * @throws Throws an error if there's an issue to update BulkActionInfo in the DB Repository.
 */
export const bulkActionInfoUpdateFunc =
  (controller: BulkActionsController) =>
  async (request: BulkActionInfoUpdateRequest): Promise<void> => {
    try {
      await controller.dbRepository.updateBulkActionInfo(request);
    } catch (error) {
      controller.logger.error(prefixLogMessage("error updating record"), { error });
      throw error;
    }
  };

function prefixLogMessage(message: string): string {
  return `bulkActionInfoUpdate: ${message}`;
}
