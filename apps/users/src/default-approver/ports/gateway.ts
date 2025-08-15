import type * as aws from "aws-sdk";
import type { PublishResponse } from "aws-sdk/clients/sns";
import type { PromiseResult } from "aws-sdk/lib/request";

import type { DefaultApprover } from "@core/center-sdk";

import type { SNSGatewayTopicType } from "../adapters/gateways/sns";

/**
 * `ISNSGateway` provides an abstraction over AWS SNS (Simple Notification Service)
 * functionalities, offering methods to send messages.
 */
export type ISNSGateway = {
  /**
   * Sends a message to an SNS topic.
   *
   * @param msg - The message payload to be sent to the SNS topic. Can be of any type.
   * @param type - The sns topic type based on db record created.
   * @param msgAttributes - Optional attributes for the message being sent.
   *                        Helps categorize, filter, and handle the message.
   * @returns A promise that resolves to the result of the SNS publish operation.
   *          On successful message send, it resolves to `aws.SNS.PublishResponse`,
   *          otherwise, it resolves to an error of type `aws.AWSError`.
   */
  sendMessage: (
    msg: any,
    type: SNSGatewayTopicType,
    msgAttributes?: aws.SNS.MessageAttributeMap,
  ) => Promise<PromiseResult<PublishResponse, aws.AWSError>>;
};

/**
 * `ISNSGateway` provides an abstraction over AWS SNS (Simple Notification Service)
 * functionalities, offering methods to send messages.
 */
export type ISchedulerGateway = {
  /**
   * Creates schedule event.
   *
   * @param defaultApprover - Default Approver used to create scheduler event.
   * @returns A promise that resolves to void`.
   */
  createScheduleEvent: (defaultApprover: DefaultApprover) => Promise<void>;

  /**
   * Deletes schedule event.
   *
   * @param defaultApprover - Default Approver used to find and delete scheduler event.
   * @returns A promise that resolves to void`.
   */
  deleteScheduleEvent(defaultApprover: DefaultApprover): Promise<void>;
};
