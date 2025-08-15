import { Time, type IContext } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import type { ILogger } from "@core/logger";

import { EventBridgeGateway } from "../adapters/gateways/eventbridge";
import { SNSGateway } from "../adapters/gateways/sns";
import { DynamoDBRepository } from "../adapters/repositories/dynamodb/defaultApprover";
import { getEnvVar, getLogger } from "../cmd/common";
import { DefaultApproverController } from "../controllers/base";
import type { DefaultApproverUpsertRequest } from "../domain/defaultApprover";
import type { IController } from "../ports/controller";
import type { ISchedulerGateway, ISNSGateway } from "../ports/gateway";
import type { IRepository } from "../ports/repository";

/**
 * Handles a request to upsert default approver.
 *
 * @param {DefaultApproverUpsertRequest} request - The request object containing the requestBody with the default approver data.
 * @param {IContext} ctx - The context object containing the user's orgID.
 * @returns {Promise<DefaultApprover>} The response object with the upserted default approver.
 * @throws {Error} If upserting fails.
 */
export const defaultApproverUpsert = async (
  request: DefaultApproverUpsertRequest,
  ctx: IContext,
) => {
  // Pulling these constants out of the handler allows AWS Lambda to cache them between invocations
  const tableName: string = getEnvVar("DEFAULT_APPROVER_TABLE_NAME");

  const logger: ILogger = getLogger();
  const snsGateway: ISNSGateway = new SNSGateway({
    topicArns: {
      defaultApproverCreatedTopicArn: "",
      defaultApproverUpdatedTopicArn: "",
      defaultApproverScheduledTopicArn: "",
    },
    logger,
  });
  const schedulerGateway: ISchedulerGateway = new EventBridgeGateway({
    logger,
  });
  const dynamoDbClient = new DynamoDBClient(undefined, ctx);
  const dbRepository: IRepository = new DynamoDBRepository({
    tableName,
    coreDbClient: dynamoDbClient,
    logger,
  });
  const controller: IController = new DefaultApproverController({
    ctx,
    dbRepository,
    logger,
    snsGateway,
    schedulerGateway,
  });

  if (!request.userID) {
    throw "userID must be provided to create default approver records";
  }

  const schedule = request.defaultApprover?.schedule;

  // what happens if they pass in two schedules in the past? with fromEffectiveDate = false
  // do we process the later effectiveDate last and use that?

  // check to make sure that the same date is not passed in twice on request
  const checkedSchedule: Record<string, number> = {};
  schedule?.forEach((sched) => {
    const parsedEffectiveDateTime = Time.parseDateTime(sched.effectiveDate);
    if (parsedEffectiveDateTime) {
      // Calculate the difference in days between the given date and the current date
      const diffInDays = parsedEffectiveDateTime.diffNow("days").toObject().days;

      // Calculate the difference in years between the given date and the current date
      const diffInYears = parsedEffectiveDateTime.diffNow("years").toObject().years;

      if (!diffInYears || !diffInDays) {
        throw "Could not properly parse scheduled approver effective date";
      }

      // Check if the difference is greater than 1 year
      if (diffInYears > 1) {
        throw "scheduled approver effective date was greater than 365 days in the future";
      }

      // Check if the difference is greater than 30 days
      // Note that effective date is a start of the day, which is already before current timestamp
      if (diffInDays <= -31) {
        throw "scheduled approver effective date was greater than 30 days in the past";
      }
    }
    if (checkedSchedule[sched.effectiveDate]) {
      checkedSchedule[sched.effectiveDate]!++;
    } else {
      checkedSchedule[sched.effectiveDate] = 1;
    }
  });

  for (const value of Object.values(checkedSchedule)) {
    if (value > 1) {
      throw "Cannot have same effective date for two schedules";
    }
  }

  dynamoDbClient.setCtx(ctx);

  try {
    const response = await controller.defaultApproverUpsert(request);
    ctx.logger.verbose(prefixLogMessage("default approver upsert completed"));

    return response;
  } catch (err) {
    ctx.logger.error(prefixLogMessage("default approver upsert failed"), { error: err });
    throw err;
  }
};

const prefixLogMessage = (message: string): string => `upsertDefaultApprover: ${message}`;
