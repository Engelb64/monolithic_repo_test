import { ApiResponse, type Api, type IContext } from "@core/common";

import { getBulkActionInfoRecord } from "../adapters/repositories/dynamodb/api";

/**
 * Retrieves a bulk action by its ID.
 *
 * @param request - The request object containing the pathParams property with the bulkActionID.
 * @param ctx - The context object.
 * @returns The response object containing the status code, result data, and success message.
 */
export default async (request: Api.IRequest, ctx: IContext) => {
  const bulkActionsInfoID = request?.pathParams?.bulkActionsInfoID;
  // Check if param exists
  if (!bulkActionsInfoID) {
    const error = new Error("bulkActionsInfoID missing from request path ");
    ctx.logger.error(prefixLogMessage(error.message));

    return ApiResponse.invalidRequest({ error });
  }

  try {
    // Get BulkActionInfo Record
    const bulkActionInfoRecord = await getBulkActionInfoRecord(ctx, bulkActionsInfoID);
    ctx.logger.verbose(prefixLogMessage("bulkActionInfo entry found"), { bulkActionInfoRecord });

    return ApiResponse.ok(bulkActionInfoRecord);
  } catch {
    // Return Not Found if no record found
    return ApiResponse.notFound();
  }
};

const prefixLogMessage = (message: string): string => `getBulkActionsByID: ${message}`;
