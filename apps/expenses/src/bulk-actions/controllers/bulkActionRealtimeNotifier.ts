import type { SemaphoreEventData } from "@core/semaphore-manager";

import {
  BULK_ACTION_INFO_ENTITY_TYPE,
  BULK_ACTION_INFO_REALTIME_UPDATED_EVENT_TYPE,
  SEMAPHORE_REALTIME_UPDATED_EVENT_TYPE,
} from "../consts";
import type { BulkActionInfo, BulkActionsInfoStatus } from "../types";
import type { BulkActionsController } from "./base";

type BulkActionInfoPusherMessage = {
  ID: string;
  status: BulkActionsInfoStatus;
  userID: string;
  completedAtUnix?: number;
};

const BATCH_SIZE = 100;

/**
 * Factory function to create a handler for processing SQS events related to Bulk Actions and Semaphores.
 *
 * @param controller - An instance of the `BulkActionsController` that contains the necessary utilities like logging and Real-Time gateway.
 * @returns A function that takes two parameters: orgId and message.
 *
 * @throws Throws an error if there's an issue sending a message via the Real-Time Gateway.
 */
export const bulkActionRealtimeNotifierFunc =
  (controller: BulkActionsController) =>
  async (
    orgId: string,
    slot: string,
    message: BulkActionInfo | SemaphoreEventData,
  ): Promise<void> => {
    let eventType: string;
    let pusherMessage: BulkActionInfoPusherMessage | SemaphoreEventData;

    switch (true) {
      case isBulkActionInfoMessage(message): {
        const bulkActionInfo = message as BulkActionInfo;
        eventType = BULK_ACTION_INFO_REALTIME_UPDATED_EVENT_TYPE;
        pusherMessage = {
          ID: bulkActionInfo.ID,
          completedAtUnix: bulkActionInfo.completedAtUnix,
          userID: bulkActionInfo.userID,
          status: bulkActionInfo.status,
        } as BulkActionInfoPusherMessage;

        await controller.realtimeNotifierGateway.sendNotification({
          orgID: orgId,
          slot,
          eventType,
          message: pusherMessage,
        });

        return;
      }
      case isSemaphoreMessage(message): {
        // this doesnt work to narrow message because of the `switch(true)`
        // this requires TypeScript 5.3+ https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-3.html
        // To handle for now, we will check the type in the switch, then assert it below
        assertIsSemaphoreMessage(message);
        eventType = SEMAPHORE_REALTIME_UPDATED_EVENT_TYPE;
        let pusherMessages: SemaphoreEventData[] = [];
        for (let i = 0; i < message.entityIds.length; i += BATCH_SIZE) {
          const batch = message.entityIds.slice(i, i + BATCH_SIZE);
          pusherMessages = [...pusherMessages, { ...message, entityIds: batch }];
        }

        await controller.realtimeNotifierGateway.sendBatchNotifications({
          orgID: orgId,
          slot,
          eventType,
          messages: pusherMessages,
        });

        return;
      }
      default: {
        const error = new Error("Invalid message type");
        controller.logger.error(prefixLogMessage(error.message), { error });

        throw error;
      }
    }
  };

const isBulkActionInfoMessage = (
  message: BulkActionInfo | SemaphoreEventData,
): message is BulkActionInfo =>
  "action" in message && message.entityType === BULK_ACTION_INFO_ENTITY_TYPE;

const isSemaphoreMessage = (
  message: BulkActionInfo | SemaphoreEventData,
): message is SemaphoreEventData => "entityIds" in message && "isLocked" in message;

// Assertions must be proper functions, not arrow functions
// https://github.com/microsoft/TypeScript/issues/53450
function assertIsSemaphoreMessage(
  message: BulkActionInfo | SemaphoreEventData,
): asserts message is SemaphoreEventData {
  if (!isSemaphoreMessage(message)) throw new Error("Not semaphore message");
}

function prefixLogMessage(message: string): string {
  return `bulkActionRealtimeNotifierControllerFunc: ${message}`;
}
