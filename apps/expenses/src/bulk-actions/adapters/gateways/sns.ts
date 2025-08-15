import * as aws from "aws-sdk";
import type { PromiseResult } from "aws-sdk/lib/request";

import type { ISNSGateway } from "../../ports/gateway";

/**
 * Dependencies required for SNSGateway
 *
 * @property {aws.SNS.ClientConfiguration} options - The optional configuration for the AWS SNS client.
 * @property {string} topicArn - The Amazon Resource Name (ARN) for the SNS topic to which messages will be published.
 */
export type SNSGatewayDependencies = {
  topicArn: string;
  options?: aws.SNS.ClientConfiguration;
};

/**
 * Provides methods for sending messages to an AWS SNS topic.
 */
export class SNSGateway implements ISNSGateway {
  /**
   * Represents the AWS SNS client to communicate with the AWS SNS service.
   */
  private client: aws.SNS;

  /**
   * Stores the Amazon Resource Name (ARN) for the SNS topic to which messages will be published.
   */
  private topicArn: string;

  /**
   * Initializes a new instance of the `SNSGateway` class.
   *
   * @param {SNSGatewayDependencies} deps - The dependencies required to initialize the SNSGateway.
   */
  constructor(deps: SNSGatewayDependencies) {
    const { options, topicArn } = deps;

    this.client = new aws.SNS(options);
    this.topicArn = topicArn;
  }

  /**
   * Sends a message to the SNS topic associated with the gateway.
   *
   * @param msg - The message to be sent.
   * @param msgAttributes - Optional attributes associated with the message.
   * @returns A promise that resolves with the response from the AWS SNS service.
   */
  async sendMessage(
    msg: any,
    msgAttributes?: aws.SNS.MessageAttributeMap,
  ): Promise<PromiseResult<aws.SNS.PublishResponse, aws.AWSError>> {
    const { topicArn, client } = this;
    const params = {
      Message: JSON.stringify(msg),
      TopicArn: topicArn,
      MessageAttributes: msgAttributes,
    };

    return await client.publish(params).promise();
  }
}
