import { StepFunctions } from "aws-sdk";

import type { IContext } from "@core/common";

import {
  BulkActions,
  type StartStepFunctionInput,
  type StepFunctionInput,
  type StepFunctionInputEntityPayload,
} from "../../types";

const LAMBDA_TIMEOUT_MS = 45000;

/**
 * Starts a Step Function for a bulk action.
 * @param input - The input object containing the context, request, and bulk action information.
 * @returns A Promise that resolves to a tuple containing the execution ID and an error (if any).
 */
export const startStepFunction = async (
  input: StartStepFunctionInput,
): Promise<Record<string, any>> => {
  const { ctx } = input;

  const stepFunctionInput = createStepFunctionInput(input);

  ctx.logger.verbose("startStepFunction: step function input ", { stepFunctionInput });

  const stepFunctions = new StepFunctions();

  const stateMachineArn = ctx.config.stepFunctions?.expensesBulkActionsArn;
  if (!stateMachineArn)
    throw new Error(
      "startStepFunction: expensesBulkActionsArn not found in ctx.config.stepFunctions",
    );

  const params = { stateMachineArn, input: JSON.stringify(stepFunctionInput) };

  // Pass in request headers and request Body
  let executionOutput: StepFunctions.Types.StartExecutionOutput;

  try {
    executionOutput = await stepFunctions.startExecution(params).promise();
    const executionID = executionOutput.executionArn.split(":").pop();

    ctx.logger.verbose("startStepFunction: step function succeeded ", {
      executionOutput,
      executionID,
    });
    return { executionID, stepFunctionPayload: stepFunctionInput };
  } catch (error) {
    ctx.logger.error("startStepFunction: step function error ", { error });
    throw error;
  }
};

/**
 * Stops the execution of a Step Function.
 * @param {IContext} ctx - The context object.
 * @param {string} executionID - The ID of the execution to stop.
 * @returns {Promise<StopExecutionOutput>} - A promise that resolves with the output of the stopExecution method.
 */
export const stopStepFunction = async (ctx: IContext, executionID: string) => {
  const stepFunctions = new StepFunctions();

  const executionARN = ctx.config.stepFunctions?.expensesBulkActionsExecutionArn;
  if (!executionARN)
    throw new Error(
      "stopStepFunction: expensesBulkActionsExecutionArn not found in ctx.config.stepFunctions",
    );

  const executionArn = generateExecutionARN(executionARN, executionID);
  const params = {
    executionArn,
  };
  return await stepFunctions.stopExecution(params).promise();
};

/**
 * Extracts the execution ID from a Step Function execution ARN.
 * @param arn - The Step Function execution ARN.
 * @returns The execution ID.
 */
export const getExecutionIDfromStepFunctionExecutionArn = (arn: string): string =>
  // @ts-expect-error TS2322
  arn.split(":").pop();

/**
 * Generates an Amazon Resource Name (ARN) for a Step Function execution.
 * @param arn - The ARN of the Step Function state machine.
 * @param executionID - The ID of the Step Function execution.
 * @returns The ARN for the Step Function execution.
 */
export const generateExecutionARN = (arn: string, executionID: string): string =>
  `${arn}:${executionID}`;

/**
 * Generates a Lambda event object for the given updateLambdaArn, method, path, and context.
 * @param updateLambdaArn - The ARN of the Lambda function to update.
 * @param method - The HTTP method to use for the request.
 * @param path - The path to use for the request.
 * @param ctx - The context object containing the LambdaServiceRequest class.
 * @returns A record containing the Lambda event object.
 */
const generateLambdaEvent = (
  updateLambdaArn: string,
  method: string,
  path: string,
  ctx: IContext,
  // eslint-disable-next-line max-params
): Record<string, any> => {
  // @ts-expect-error TS2532
  const lambdaEvent = new ctx.params.LambdaServiceRequest(
    updateLambdaArn,
    method,
    path,
    ctx,
  ).lambdaEvent();
  lambdaEvent["context"].timeout = LAMBDA_TIMEOUT_MS;

  return lambdaEvent;
};

const createStepFunctionInput = (input: StartStepFunctionInput): StepFunctionInput => {
  const { ctx, bulkActionInfoRecord, request } = input;
  const { action, alias, orgID, userID, ID, entities } = bulkActionInfoRecord;

  const {
    // @ts-expect-error TS2339
    updateExpenseLambdaArn,
    // @ts-expect-error TS2339
    unlockExpenseSemaphoreLambdaArn,
    // @ts-expect-error TS2339
    updateExpenseBulkActionInfoLambdaArn,
  } = ctx.config.lambdas;
  const updateLambdaArn = `${updateExpenseLambdaArn}:${alias}`;
  // const updateLambdaArn = `arn:aws:lambda:us-west-2:563373298995:function:expenses-bulkActionInfoUpdate_stage:${alias}`;

  let path = "/v3.0";
  let requestBody: Record<string, any>;

  switch (action as BulkActions) {
    case BulkActions.APPROVE:
      path = `${path}/{expenseID}/status`;
      requestBody = { status: "approved" };
      break;
    case BulkActions.ARCHIVE:
      path = `${path}/{expenseID}/status`;
      requestBody = { status: "readyToPost" };
      break;
    case BulkActions.UNARCHIVE:
      path = `${path}/{expenseID}/unarchive`;
      requestBody = { status: "unarchive" };
      break;
    case BulkActions.MARK_AS_PERSONAL:
      path = `${path}/{expenseID}`;
      requestBody = { isPersonal: true };
      break;
    case BulkActions.UNMARK_AS_PERSONAL:
      path = "/v3.0/{expenseID}";
      requestBody = { isPersonal: false };
      break;
    default: {
      const err = new Error(`Invalid bulk action: ${action}`);
      ctx.logger.error(err.message, { error: err });
      throw err;
    }
  }

  const lambdaPayload = generateLambdaEvent(updateLambdaArn, "PUT", path, ctx);

  // Create entityPayload array
  const entityPayload: StepFunctionInputEntityPayload[] = Object.keys(entities).map((id) => ({
    pathParams: { expenseID: id },
    requestBody,
    queryParams: request?.queryParams || {},
  }));

  return {
    waitDurationSeconds: 10,
    lambdas: {
      updateEntityLambdaArn: updateLambdaArn,
      unlockSemaphoreLambdaArn: `${unlockExpenseSemaphoreLambdaArn}:${alias}`,
      updateBulkActionInfoLambdaArn: `${updateExpenseBulkActionInfoLambdaArn}:${alias}`,
    },
    bulkActionInfoRecord: {
      action,
      alias,
      orgID,
      userID,
      ID,
    },
    entityPayload,
    lambdaPayload,
  };
};
