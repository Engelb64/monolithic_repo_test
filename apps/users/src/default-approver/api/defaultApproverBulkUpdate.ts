import type { IContext, IUser } from "@core/common";
import type { DefaultApproverSchedule } from "@core/common/src/interfaces/User";
import type { ILogger } from "@core/logger";

import { EventBridgeGateway } from "../adapters/gateways/eventbridge";
import { SNSGateway } from "../adapters/gateways/sns";
import { DynamoDBRepository } from "../adapters/repositories/dynamodb/defaultApprover";
import { getEnvVar, getLogger } from "../cmd/common";
import { DefaultApproverController } from "../controllers/base";
import type {
  DefaultApproverBulkUpdateRequest,
  DefaultApproverUpsertRequest,
} from "../domain/defaultApprover";
import type { IController } from "../ports/controller";
import type { ISchedulerGateway, ISNSGateway } from "../ports/gateway";
import type { IRepository } from "../ports/repository";

/**
 * Handles a request to bulk update default approver.
 *
 * @param {DefaultApproverBulkUpdateRequest} request - The request object containing the requestBody with the array of default approver data.
 * @param {IContext} ctx - The context object containing the user's orgID.
 * @returns {Promise<ApiResponse<(Omit<IUser, "loginID" | "orgID" | "cards" | "emailAddress" | "firstName" | "lastName" | "hasRole" | "hasToggle" | "highestRole" | "roles"> | null)[]>>} The response object with the upserted default approver.
 * @throws {Error} If bulk upsert fails.
 */
export const defaultApproverBulkUpdate = async (
  request: DefaultApproverBulkUpdateRequest,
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
  const dynamoDbClient = ctx.params?.dbClient;

  if (!dynamoDbClient) {
    throw new Error("No db client found");
  }

  const promises = request.items.map(async (item) => {
    // moving inside loop so that there is a separate list for transaction for each request item
    // otherwise we are gettng race condition where two loop items try to write the same item to dynamo
    // happens because db client tracks all transaction items in a single array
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

    if (!item.userID) {
      throw "userID must be provided to create default approver records";
    }

    const upsertRequest: DefaultApproverUpsertRequest = {
      defaultApprover: {
        userID: item.userID,
        defaultApproverID: item.approverID,
        schedule: item.schedule,
      },
      orgID: ctx.user.orgID,
      userID: item.userID,
    };

    return await controller.defaultApproverUpsert(upsertRequest);
  });

  const results = await Promise.allSettled(promises);

  const errs: string[] = [];
  const response = results.map((result) => {
    if (result.status === "fulfilled") {
      const res: Pick<IUser, "ID" | "defaultApproverSchedule" | "defaultApprover"> = {
        ID: result.value.userID,
        defaultApproverSchedule: result.value.schedule?.map((sched) => {
          const defaultApproverSchedule: DefaultApproverSchedule = {
            ID: sched.ID,
            defaultApproverID: sched.defaultApproverID,
            effectiveDate: sched.effectiveDate,
            fromEffectiveDate: sched.fromEffectiveDate,
            defaultApprover: sched.defaultApproverID
              ? {
                  ID: sched.defaultApproverID,
                  // need to find the name on the schedule that was passed in
                  name: sched.approverName ?? "",
                }
              : undefined,
          };
          return defaultApproverSchedule;
        }),
        defaultApprover: {
          ID: result.value.defaultApproverID ?? null,
          name: result.value.approverName ?? null,
        },
      };
      return res;
    } else {
      errs.push(result.reason);

      return null;
    }
  });

  if (errs.length) {
    ctx.logger.warn("Errors occurred during bulk default approver update: ", errs);
  }

  return response;
};
