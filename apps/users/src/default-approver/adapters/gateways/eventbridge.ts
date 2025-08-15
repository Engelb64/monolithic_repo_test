import * as aws from "aws-sdk";
import type {
  CreateScheduleInput,
  DeleteScheduleInput,
  GetScheduleInput,
  UpdateScheduleInput,
} from "aws-sdk/clients/scheduler";

import type { DefaultApprover } from "@core/center-sdk";
import { DateTime } from "@core/common";
import type { ILogger } from "@core/logger";

import { getEnvVar } from "../../cmd/common";
import type { ISchedulerGateway } from "../../ports/gateway";

/**
 * Dependencies required for SNSGateway
 *
 * @property {aws.SNS.ClientConfiguration} options - The optional configuration for the AWS SNS client.
 * @property {string} topicArn - The Amazon Resource Name (ARN) for the SNS topic to which messages will be published.
 */
export type EventBridgeGatewayDependencies = {
  logger: ILogger;
  options?: aws.EventBridge.ClientConfiguration;
};

/**
 * Provides methods for sending messages to an AWS SNS topic.
 */
export class EventBridgeGateway implements ISchedulerGateway {
  /**
   * Represents the AWS SNS client to communicate with the AWS SNS service.
   */
  private client: aws.Scheduler;

  private logger: ILogger;

  /**
   * Initializes a new instance of the `AWS Event Bridge` class.
   *
   * @param {EventBridgeGatewayDependencies} deps - The dependencies required to initialize the SNSGateway.
   */
  constructor(deps: EventBridgeGatewayDependencies) {
    const { options, logger } = deps;

    this.client = new aws.Scheduler(options);
    this.logger = logger;
  }

  /**
   * Creates or updates schedule event in aws event bridge.
   *
   * @param defaultApprover - The default approver to be the schedule payload.
   * @returns A promise that resolves with void.
   */
  async createScheduleEvent(defaultApprover: DefaultApprover): Promise<void> {
    if (!defaultApprover.effectiveDate) {
      throw "Cannot create schedule without an effective date";
    }

    const scheduleDateTimeCST = DateTime.fromFormat(defaultApprover.effectiveDate, "yyyy-MM-dd", {
      zone: "America/Chicago",
    })
      .toISO({ includeOffset: false })
      .split(".")?.[0];

    const updateDefaultApproverRecordLambdaArn = getEnvVar(
      "DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_ARN",
    );

    const updateDefaultApproverRecordLambdaRoleArn = getEnvVar(
      "DEFAULT_APPROVER_UPDATE_RECORD_BY_SCHEDULE_EVENT_LAMBDA_ROLE_ARN",
    );

    const scheduleName = `DefaultApproverSchedule-${defaultApprover.id}`;
    const scheduleExpression = `at(${scheduleDateTimeCST})`; // "rate(1 minute)";
    const scheduleExpressionTimezone = "America/Chicago";
    const flexibleTimeWindow = { Mode: "OFF" };
    const target: aws.Scheduler.Target = {
      Arn: updateDefaultApproverRecordLambdaArn,
      Input: JSON.stringify(defaultApprover),
      RoleArn: updateDefaultApproverRecordLambdaRoleArn,
    };

    try {
      const getScheduleInput: GetScheduleInput = {
        Name: scheduleName,
      };

      // Get Schedule. Will Error and get caught if it does not exist
      await this.client.getSchedule(getScheduleInput).promise();

      const updateScheduleInput: UpdateScheduleInput = {
        Name: scheduleName,
        ScheduleExpression: scheduleExpression,
        ScheduleExpressionTimezone: scheduleExpressionTimezone,
        FlexibleTimeWindow: flexibleTimeWindow,
        Target: target,
      };

      // Update schedule if found
      await this.client.updateSchedule(updateScheduleInput).promise();

      this.logger.info("schedule updated with name: ", scheduleName);
    } catch (error) {
      if (isResourceNotFoundException(error)) {
        this.logger.info(
          `Schedule was not found with name: ${scheduleName}. Creating new schedule`,
        );

        const createScheduleInput: CreateScheduleInput = {
          Name: scheduleName,
          ScheduleExpression: scheduleExpression,
          ScheduleExpressionTimezone: scheduleExpressionTimezone,
          FlexibleTimeWindow: flexibleTimeWindow,
          Target: target,
        };

        await this.client.createSchedule(createScheduleInput).promise();

        this.logger.info("schedule created with name: ", scheduleName);

        return;
      }

      // Handle other errors if needed
      throw error;
    }

    return;
  }

  /**
   * deletes schedule event in aws event bridge.
   *
   * @param defaultApprover - The default approver used to find the schedule to delete.
   * @returns A promise that resolves with void.
   */
  async deleteScheduleEvent(defaultApprover: DefaultApprover): Promise<void> {
    const scheduleName = `DefaultApproverSchedule-${defaultApprover.id}`;

    try {
      const deleteScheduleInput: DeleteScheduleInput = {
        Name: scheduleName,
      };

      // delete schedule
      await this.client.deleteSchedule(deleteScheduleInput).promise();

      this.logger.info("schedule deleted: ", scheduleName);
    } catch (error) {
      if (isResourceNotFoundException(error)) {
        this.logger.error("defaultApprover: delete schedule not found: ", error.message);
      }

      // Handle other errors if needed
      throw error;
    }

    return;
  }
}

const isResourceNotFoundException = (error): error is aws.AWSError => {
  const RESOURCE_NOT_FOUND_EXCEPTION_TYPE = "ResourceNotFoundException";

  return error.code == RESOURCE_NOT_FOUND_EXCEPTION_TYPE;
};
