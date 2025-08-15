import { ApiResponse, type Api, type IContext } from "@core/common";
import { EntityType, SemaphoreManager } from "@core/semaphore-manager";

import { stopStepFunction } from "../adapters/gateways/stepfunction";
import { updateBulkActionInfoRecord } from "../adapters/repositories/dynamodb/api";

/**
 * Deletes a bulk action by its ID.
 *
 * @param request - The request object containing the pathParams property with the bulkActionID.
 * @param ctx - The context object.
 * @returns The response object containing the status code, result data, and success message.
 */
export default async (request: Api.IRequest, ctx: IContext) => {
  // Placeholder for future implementation for deleteBulkActionsByID handler

  const { bulkActionsInfoID, bulkActionsExecutionID } = request?.pathParams ?? {};

  if (!bulkActionsInfoID || !bulkActionsExecutionID)
    return ApiResponse.invalidRequest("missing required request parameters");

  ctx.logger.verbose(prefixLogMessage("request params"), {
    bulkActionsInfoID,
    bulkActionsExecutionID,
  });

  try {
    const deleteBulkActionResponse = await stopStepFunction(ctx, bulkActionsExecutionID);
    ctx.logger.verbose(prefixLogMessage("step function stop execution response"), {
      deleteBulkActionResponse,
    });
  } catch (error) {
    ctx.logger.error(prefixLogMessage("step function stop execution error"), { error });
    return ApiResponse.invalidRequest({ error });
  }

  try {
    ctx.logger.verbose(prefixLogMessage("updating BulkActionInfo record"));
    const bulkActionInfo = await updateBulkActionInfoRecord(ctx, bulkActionsInfoID);

    ctx.logger.verbose(prefixLogMessage("updated BulkActionInfo record"), { bulkActionInfo }); // data.Attributes will contain the updated item

    //Unlock the entities with the semaphore manager
    const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
    await semaphoreManager.unlock(Object.keys(bulkActionInfo.entities).map((key) => key));

    ctx.logger.verbose(prefixLogMessage("entities unlocked with semaphore manager"));

    return ApiResponse.ok({ deleted: true });
  } catch (error) {
    ctx.logger.error(
      prefixLogMessage(`unable to delete bulk action: ${bulkActionsInfoID} not found`),
    );
    return ApiResponse.invalidRequest({ error });
  }
};

const prefixLogMessage = (message: string): string => `deleteBulkActionsByID: ${message}`;
