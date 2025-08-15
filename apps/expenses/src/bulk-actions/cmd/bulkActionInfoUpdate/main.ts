// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { Handler } from "aws-lambda";

import { wrapLambdaHandler, type ILogger } from "@core/logger";

import { DynamoDBRepository } from "../../adapters/repositories/dynamodb/base";
import { BulkActionsController } from "../../controllers/base";
import { BulkActionInfoUpdateHandler } from "../../handlers/bulkActionInfoUpdate";
import type { IController } from "../../ports/controller";
import type { IRepository } from "../../ports/repository";
import { getEnvVar, getLogger } from "../common";

// Pulling these constants out of the handler allows AWS Lambda to cache them between invocations
const tableName: string = getEnvVar("BULK_ACTION_INFO_TABLE_NAME");

const logger: ILogger = getLogger();
const dbRepository: IRepository = new DynamoDBRepository({ tableName });
const controller: IController = new BulkActionsController({ dbRepository, logger });
const bulkActionInfoUpdateHandler = new BulkActionInfoUpdateHandler({ controller, logger });

/**
 * Main handler function for updating bulk action information, typically invoked as a step in a State Machine.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event - The BulkActionInfo update request.
 * @returns - A promise that resolves when the update processing is completed.
 */
export const handler: Handler = wrapLambdaHandler(async (event: any): Promise<void> => {
  await bulkActionInfoUpdateHandler.handle(event);
});
