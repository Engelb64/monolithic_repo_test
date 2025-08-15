import { ApiResponse, type Api, type IContext } from "@core/common";
import { EntityType, SemaphoreManager } from "@core/semaphore-manager";
import { Validators } from "@core/service";

import { startStepFunction, stopStepFunction } from "../adapters/gateways/stepfunction";
import {
  createBulkActionInfoRecord,
  generateBulkActionInfoEntities,
  generateBulkActionInfoRecord,
} from "../adapters/repositories/dynamodb/api";
import {
  BulkActions,
  BulkActionsInfoStatus,
  BulkActionToggleMap,
  type BulkActionInfoRecord,
  type GenerateBulkActionInfoRecordInput,
  type StartStepFunctionInput,
} from "../types";
import { isValueInEnum } from "./common";

/**
 * Handles a request to create bulk actions.
 *
 * @param {Api.IRequest} request - The request object containing the requestBody with the action and expenseIDs.
 * @param {IContext} ctx - The context object containing the user's orgID.
 * @returns {Promise<ApiResponse>} The response object with the created bulk actions.
 * @throws {Error} If no orgID is specified on the calling user's profile.
 */
export default async (request: Api.IRequest, ctx: IContext) => {
  const { requestBody } = request;

  // Get BulkAction and Entities from Request Body
  const { bulkAction } = requestBody;
  let { entities = [] } = requestBody;

  ctx.logger.verbose("createBulkActions Request Body", { requestBody });
  // @ts-expect-error TS2345
  if (!ctx.user.hasToggle(BulkActionToggleMap.get(bulkAction?.toUpperCase().trim()))) {
    const error = new Error(
      `${bulkAction
        ?.toUpperCase()
        .trim()} is not enabled for the organization. Please contact your administrator`,
    );
    ctx.logger.error(prefixLogMessage(error.message), { error });
    throw ApiResponse.invalidRequest({ error });
  }

  // Validate Request Body
  const errors = Validators.SchemaValidator.validate(
    requestBody,
    // @ts-expect-error TS18048
    ctx.params.OpenAPI.definitions.PostBulkActionsRequest,
  );
  if (errors.length !== 0) {
    ctx.logger.error(prefixLogMessage("request body validation error"), { errors });
    return ApiResponse.invalidRequest({ error: errors });
  }

  // Validate Entities
  if (entities.length === 0) {
    const error = new Error("can't create bulk action with no entities");
    ctx.logger.error(prefixLogMessage(error.message), { error });
    throw ApiResponse.invalidRequest({ error });
  }

  // Validate Entities
  if (entities.length > 500) {
    const error = new Error("bulk actions are limited to up to 500 entities");
    ctx.logger.error(prefixLogMessage(error.message), { error });
    throw ApiResponse.invalidRequest({ error });
  }

  // Check if BulkAction is valid
  if (!isValueInEnum(bulkAction, { ...BulkActions })) {
    const error = new Error(`can't create bulk action with invalid action ${bulkAction}`);
    ctx.logger.error(prefixLogMessage(error.message), { error });
    throw ApiResponse.invalidRequest({ error });
  }

  //Before we lock the requested entities, we need to make sure they aren't already locked.
  //If we receive a set where some are locked and the others aren't, we want to lock and act
  //on the unlocked entities. Then we want to return the list of locked entities from the API
  //response, so the UI can notify the user that some weren't included.
  const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
  const semaphores = await semaphoreManager.loadSemaphores();

  const idsOfLockedEntities = [];
  const idsOfUnlockedEntities = [];
  entities.forEach((entityId) => {
    const semaphore = semaphoreManager.findSemaphore(entityId);
    // @ts-expect-error TS2345
    if (semaphore) idsOfLockedEntities.push(entityId);
    // @ts-expect-error TS2345
    else idsOfUnlockedEntities.push(entityId);
  });
  entities = idsOfUnlockedEntities;

  ctx.logger.verbose(prefixLogMessage("DEBUGGING INFO:"), {
    semaphores,
    lockedEntities: idsOfLockedEntities,
    unlockedEntities: idsOfUnlockedEntities,
  });

  if (idsOfLockedEntities.length !== 0) {
    ctx.logger.warn(
      prefixLogMessage(
        "Some entities were skipped because they are already locked by another operation.",
      ),
      { idsOfLockedEntities },
    );
  }

  if (idsOfUnlockedEntities.length === 0)
    return ApiResponse.invalidRequest("All specified entities are locked by another bulk action.");

  // Create BulkActionInfo Record to use pass to the Step Function Input and Create BulkActionInfo Record in DynamoDB
  const { headers } = request;
  const slot = headers["x-center-cloud-slot"]! || ctx.alias;
  const bulkActionInfoInput: GenerateBulkActionInfoRecordInput = {
    ctx,
    entities,
    action: bulkAction,
    // @ts-expect-error TS2322
    alias: slot,
  };
  const bulkActionInfoRecord: BulkActionInfoRecord =
    generateBulkActionInfoRecord(bulkActionInfoInput);

  // Start Step Function Execution
  let stepFunctionInput: StartStepFunctionInput;

  try {
    await semaphoreManager.lock(entities);
    ctx.logger.verbose(prefixLogMessage(`${entities.length} entities locked.`));
  } catch (error) {
    ctx.logger.error(prefixLogMessage("unable to lock entities"), { error });
    return ApiResponse.serverError({ error });
  }

  try {
    stepFunctionInput = { ctx, request, bulkActionInfoRecord };
    const { executionID, stepFunctionPayload } = await startStepFunction(stepFunctionInput);

    // Update BulkActionInfo Record with Execution ID and Step Function Input
    bulkActionInfoRecord.executionID = executionID as string;
    bulkActionInfoRecord.updatePayload = JSON.stringify(stepFunctionPayload);
  } catch (error) {
    try {
      // If there's an error starting the step function, unlock the entities and throw an error
      await semaphoreManager.unlock(entities);
      ctx.logger.verbose(
        prefixLogMessage("entities unlocked after step function execution error"),
        { error },
      );

      try {
        await createBulkActionInfoRecord(ctx, {
          ...bulkActionInfoRecord,
          status: BulkActionsInfoStatus.FAILED_TO_START,
          entities: generateBulkActionInfoEntities(entities, BulkActionsInfoStatus.FAILED_TO_START),
        });
        ctx.logger.verbose(
          prefixLogMessage("bulk action info created after step function execution error"),
          { error },
        );
      } catch (err) {
        ctx.logger.error(
          prefixLogMessage("bulk action info creation failed after step function execution error"),
          { error: err },
        );
      }
    } catch (err) {
      ctx.logger.error(
        prefixLogMessage("entities failed to unlock after step function execution error"),
        { error: err },
      );

      try {
        await createBulkActionInfoRecord(ctx, {
          ...bulkActionInfoRecord,
          status: BulkActionsInfoStatus.FAILED_TO_START,
          entities: generateBulkActionInfoEntities(entities, BulkActionsInfoStatus.FAILED_TO_START),
        });
        ctx.logger.verbose(
          prefixLogMessage("bulk action info created after step function execution error"),
          { error },
        );
      } catch (e) {
        ctx.logger.error(
          prefixLogMessage("bulk action info creation failed after step function execution error"),
          { error: e },
        );
      }
      return ApiResponse.serverError({ error });
    }

    ctx.logger.error(prefixLogMessage("unable to start step function"), { error });
    return ApiResponse.serverError({ error });
  }

  try {
    // Create BulkActionInfo Record in DynamoDB
    await createBulkActionInfoRecord(ctx, bulkActionInfoRecord);
    ctx.logger.verbose(prefixLogMessage("bulkActionInfo record created."), {
      bulkActionInfoRecord,
    });

    // Return BulkACtionInfo Object ID and Step Function Execution ARN
    const responseBody = {
      ID: bulkActionInfoRecord.ID,
      executionID: bulkActionInfoRecord.executionID,
    };

    return ApiResponse.created(responseBody);
  } catch (error) {
    ctx.logger.error(prefixLogMessage("bulkActionInfo record failed to be created"), {
      bulkActionInfoRecord,
    });

    try {
      const cancelStepFunction = await stopStepFunction(ctx, bulkActionInfoRecord.executionID);
      ctx.logger.verbose(prefixLogMessage("step function execution successfully cancelled"), {
        cancelStepFunction,
      });
    } catch (err) {
      ctx.logger.error(prefixLogMessage("step function execution failed to cancel"), { error });
      return ApiResponse.serverError({ error: err });
    }

    try {
      await semaphoreManager.unlock(entities);
      ctx.logger.verbose(
        prefixLogMessage("entities unlocked after bulkActionInfo record failed to be created"),
        { error },
      );
    } catch (err) {
      // TODO: Send Failure notification to Semaphore Queue
      ctx.logger.error(
        prefixLogMessage(
          "entities failed to unlock after bulkActionInfo record failed to be created",
        ),
        { error: err },
      );
      return ApiResponse.serverError({ error });
    }

    return ApiResponse.serverError({ error });
  }
};

const prefixLogMessage = (message: string): string => `createBulkActions: ${message}`;
