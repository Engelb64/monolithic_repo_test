import * as aws from "aws-sdk";
import type { PublishResponse } from "aws-sdk/clients/sns";
import type { PromiseResult } from "aws-sdk/lib/request";

import type { ILogger } from "@core/logger";

import type { ISNSGateway } from "../../ports/gateway";

/**
 * Dependencies required for SNSGateway
 *
 * @property {aws.SNS.ClientConfiguration} options - The optional configuration for the AWS SNS client.
 * @property {string} topicArn - The Amazon Resource Name (ARN) for the SNS topic to which messages will be published.
 */
export type SNSGatewayDependencies = {
  logger: ILogger;
  topicArns: SNSGatewayTopicArns;
  options?: aws.SNS.ClientConfiguration;
};

export type SNSGatewayTopicType = "CREATED" | "UPDATED" | "SCHEDULED";

type SNSGatewayTopicArns = {
  defaultApproverCreatedTopicArn: string;
  defaultApproverScheduledTopicArn: string;
  defaultApproverUpdatedTopicArn: string;
};

/**
 * Provides methods for sending messages to an AWS SNS topic.
 */
export class SNSGateway implements ISNSGateway {
  /**
   * Represents the AWS SNS client to communicate with the AWS SNS service.
   */
  private client: aws.SNS;

  private logger: ILogger;

  /**
   * Stores the Amazon Resource Name (ARN) for the SNS topic to which messages will be published.
   */
  private topicArns: SNSGatewayTopicArns;

  /**
   * Initializes a new instance of the `SNSGateway` class.
   *
   * @param {SNSGatewayDependencies} deps - The dependencies required to initialize the SNSGateway.
   */
  constructor(deps: SNSGatewayDependencies) {
    const { options, topicArns, logger } = deps;

    this.client = new aws.SNS(options);
    this.logger = logger;
    this.topicArns = topicArns;
  }

  /**
   * Sends a message to the SNS topic associated with the gateway.
   *
   * @param msg - The message to be sent.
   * @param msgAttributes - Optional attributes associated with the message.
   * @returns A promise that resolves with the response from the AWS SNS service.
   */
  async sendMessage(
    msg: unknown,
    type: SNSGatewayTopicType,
    msgAttributes?: aws.SNS.MessageAttributeMap,
  ): Promise<PromiseResult<PublishResponse, aws.AWSError>> {
    const { topicArns, client, logger } = this;

    const topicArn: string = {
      CREATED: topicArns.defaultApproverCreatedTopicArn,
      UPDATED: topicArns.defaultApproverUpdatedTopicArn,
      SCHEDULED: topicArns.defaultApproverScheduledTopicArn,
    }[type];

    const params = {
      Message: JSON.stringify(msg),
      TopicArn: topicArn,
      MessageAttributes: msgAttributes,
    };

    try {
      logger.verbose("sending message to topic: ", topicArn);
      return client.publish(params).promise();
    } catch (err) {
      logger.error(prefixLogMessage("error sending message to topic"), { error: err });
      throw err;
    }
  }
}

const prefixLogMessage = (message: string): string => `defaultApproverDBStream: ${message}`;
