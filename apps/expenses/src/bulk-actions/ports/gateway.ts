import type * as aws from "aws-sdk";
import type { PromiseResult } from "aws-sdk/lib/request";

import type { IContext } from "@core/common";
import type { Semaphore, SemaphoreEventData } from "@core/semaphore-manager";

/**
 * `ISNSGateway` provides an abstraction over AWS SNS (Simple Notification Service)
 * functionalities, offering methods to send messages.
 */
export type ISNSGateway = {
  /**
   * Sends a message to an SNS topic.
   *
   * @param msg - The message payload to be sent to the SNS topic. Can be of any type.
   * @param msgAttributes - Optional attributes for the message being sent.
   *                        Helps categorize, filter, and handle the message.
   * @returns A promise that resolves to the result of the SNS publish operation.
   *          On successful message send, it resolves to `aws.SNS.PublishResponse`,
   *          otherwise, it resolves to an error of type `aws.AWSError`.
   */
  sendMessage: (
    msg: any,
    msgAttributes?: aws.SNS.MessageAttributeMap,
  ) => Promise<PromiseResult<aws.SNS.PublishResponse, aws.AWSError>>;
};

/**
 * `IRealtimeNotifierGateway` provides an abstraction over Pusher (Real Time Notification Service)
 * functionalities, offering methods to send notifications.
 */
export type IRealtimeNotifierGateway = {
  /**
   * Sends a batch of messages to a Pusher channel.
   *
   * @param {object} args
   * @param {string} args.orgID - The orgId message is related to.
   * @param {string} args.eventType - The event type message is related to.
   * @param {string} args.slot - The slot to send the notifications
   * @param {SemaphoreEventData[]} args.messages - The messages payload to be sent to the Pusher channel. Can be an array of any type.
   *
   * @returns A promise that resolves to the result of the Pusher trigger operation - `Pusher.Response`.
   */
  sendBatchNotifications: ({
    orgID,
    slot,
    eventType,
    messages,
  }: {
    eventType: string;
    messages: SemaphoreEventData[];
    orgID: string;
    slot: string;
  }) => Promise<void>;

  /**
   * Sends a message to a Pusher channel.
   *
   * @param {object} args
   * @param {string} args.orgID - The orgId message is related to.
   * @param {string} args.eventType - The event type message is related to.
   * @param {string} args.slot - The slot to send the notification
   * @param {unknown} args.msg - The message payload to be sent to the Pusher channel. Can be of any type.
   *
   * @returns A promise that resolves to the result of the Pusher trigger operation - `Pusher.Response`.
   */
  sendNotification: ({
    orgID,
    slot,
    eventType,
    message,
  }: {
    eventType: string;
    message: any;
    orgID: string;
    slot: string;
  }) => Promise<void>;
};

export type ISemaphoreManagerGateway = {
  findSemaphore: (entityId: string) => Semaphore;
  loadSemaphores: () => Promise<Semaphore[]>;
  lock: (entityIds: string[]) => Promise<void>;
  setContext: (ctx: IContext) => void;
  unlock: (entityIds: string[]) => Promise<void>;
};
