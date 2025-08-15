import Pusher from "pusher";

import type { SemaphoreEventData } from "@core/semaphore-manager";

import type { IRealtimeNotifierGateway } from "../../ports/gateway";

/**
 * Dependencies required for PusherGateway
 *
 * @property {string} appId - The app id from pusher config.
 * @property {string} key - The key from pusher config.
 * @property {string} secret - The secret from pusher config.
 * @property {string} cluster - The cluster from pusher config.
 */
export type PusherGatewayDependencies = {
  appId: string;
  cluster: string;
  key: string;
  secret: string;
};

/**
 * Provides methods for sending messages to RealTimeGateway.
 */
export class PusherGateway implements IRealtimeNotifierGateway {
  private client: Pusher;

  constructor(deps: PusherGatewayDependencies) {
    const { appId, key, secret, cluster } = deps;

    this.client = new Pusher({
      appId,
      key,
      secret,
      cluster,
      useTLS: true,
    });
  }

  /**
   * Sends a message to a Pusher channel.
   *
   * @param orgID - The orgID message is related to.
   * @param eventType - The event type message is related to.
   * @param message - The message payload to be sent to the Pusher channel. Can be of any type.
   *
   * @returns A promise that resolves to undefined
   */
  sendNotification = async ({
    orgID,
    slot,
    eventType,
    message,
  }: {
    eventType: string;
    message: unknown;
    orgID: string;
    slot: string;
  }): Promise<void> => {
    const channel = `private-;orgID=${orgID};slot=${slot};channel=bulkAction;entityType=expense`;

    await this.client.trigger(channel, eventType, { message });
  };

  /**
   * Sends a batch of messages to a Pusher channel.
   *
   * @param orgID - The orgID message is related to.
   * @param eventType - The event type message is related to.
   * @param messages - The message payload to be sent to the Pusher channel. Can be an array of any type.
   *
   * @returns A promise that resolves to undefined
   */
  sendBatchNotifications = async ({
    orgID,
    slot,
    eventType,
    messages,
  }: {
    eventType: string;
    messages: SemaphoreEventData[];
    orgID: string;
    slot: string;
  }): Promise<void> => {
    const channel = `private-;orgID=${orgID};slot=${slot};channel=bulkAction;entityType=expense`;

    const completeMessages: Pusher.BatchEvent[] = messages.map((message) => ({
      channel,
      name: eventType,
      data: { message },
    }));

    await this.client.triggerBatch(completeMessages);
  };
}
