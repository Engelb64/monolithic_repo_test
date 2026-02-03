import {
  SendMessageCommand,
  SendMessageCommandOutput,
  SendMessageRequest,
  SendMessageResult,
  SQSClient,
} from "@aws-sdk/client-sqs";

import { QUEUE_NAME } from "../consts";

export type ISQSMessageBody = Record<string, any>;

export type ISQSClient = {
  getQueueURL(queueName: QUEUE_NAME): string;
  send(message: ISQSMessageBody, dedupID?: string): Promise<SendMessageResult>;
};

export class SQSClientService implements ISQSClient {
  /**
   * @param message Message to send to the queue.
   */
  private sqsClient!: SQSClient;

  public getClient(): SQSClient {
    if (!this.sqsClient) {
      this.sqsClient = new SQSClient({});
    }
    return this.sqsClient;
  }

  getQueueURL(queueName: QUEUE_NAME): string {
    return `https://sqs.${process.env.AWS_REGION}.amazonaws.com/${process.env.accountId}/${queueName}_${process.env.TSID_ENVIRONMENT}`;
  }

  public async send(
    message: object | string,
    queueName: QUEUE_NAME,
    dedupID?: string,
  ): Promise<SendMessageCommandOutput> {
    const queueUrl = this.getQueueURL(queueName);
    const body = typeof message === "string" ? message : JSON.stringify(message);
    const client = this.getClient();
    const msg: SendMessageRequest = {
      QueueUrl: queueUrl,
      DelaySeconds: 10,
      // TODO: support slots in MessageAttributes, but might not be necessary when STS is adapted
      MessageBody: body,
    };

    if (queueUrl.includes("fifo")) {
      if (!dedupID) {
        throw new Error("Deduplication ID is required for FIFO queues.");
      }
      msg.MessageDeduplicationId = dedupID;
    }

    const command = new SendMessageCommand(msg);
    const response = await client.send(command);
    return response;
  }
}
