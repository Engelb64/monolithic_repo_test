import type { SQS } from "aws-sdk";

import type { BookingType } from "@core/center-sdk";
import type { IContext } from "@core/common";

import type { SQSSeeker } from "./tsid-queue-seeker";

/**
 * All queue types currently supported by this package
 */
export enum QueueType {
  Card = "Card",
  CardProgram = "CardProgram",
  CardsProcessor = "CardsProcessor",
  CardsApplyTemplateChanges = "CardsApplyTemplateChanges",
  DLQ = "DLQ",
  EmailsProcessor = "EmailsProcessor",
  Expenses = "Expenses",
  Level2Data = "Level2Data",
  Merchants = "Merchants",
  NotificationsProcessor = "NotificationsProcessor",
  TinyBird = "TinyBird",
  TMCOrgTripSync = "TMCOrgTripSync",
  TMCOrgTripSyncDLQ = "TMCOrgTripSyncDLQ",
  TMCTripDetails = "TMCTripDetails",
  TMCTripDetailsSyncDLQ = "TMCTripDetailsSyncDLQ",
  TMCOrgTravelPoliciesSync = "TMCOrgTravelPoliciesSync",
  TMCOrgTravelPoliciesSyncDLQ = "TMCOrgTravelPoliciesSyncDLQ",
  TMCUserDLQ = "TMCUserDLQ",
  TravelTasks = "TravelTasks",
  TravelTasksDLQ = "TravelTasksDLQ",
  Transaction = "Transaction",
  Vendor = "Vendor",
  DwollaTransfer = "DwollaTransfer",
  DwollaTransferDLQ = "DwollaTransferDLQ",
  DwollaOrgSubBatch = "DwollaOrgSubBatch",
  DwollaOrgSubBatchDLQ = "DwollaOrgSubBatchDLQ",
  DwollaTransferLegacy = "DwollaTransferLegacy",
  DwollaTransferLegacyDLQ = "DwollaTransferLegacyDLQ",
  ReceiptsDataProcessor = "ReceiptsDataProcessor",
  ReceiptsDataProcessorDLQ = "ReceiptsDataProcessorDLQ",
  TMCReceipt = "TMCReceipt",
  TMCReceiptDLQ = "TMCReceiptDLQ",
  SanctionScreeningProcessor = "SanctionScreeningProcessor",
  SanctionScreeningDLQ = "SanctionScreeningDLQ",
}

/**
 * A simple interface to make sure we don't try to submit a completely-incompatible
 * data type to SQSClient.send().
 */
export type ISQSMessageBody = Record<string, unknown>;

/**
 * The data structure we encode to JSON and submit to become SQSRecord.body.
 * Note that this so this actually results in an SQSRecord being passed to the
 * lambda with with `body.body` (one for SQSRecord and one for IQueuedEnvelopeMsg)
 *
 * @property {ISQSMessageBody | string} body - Message content.
 * @property {QueueType} type - QueueType enum used to indicate the format of the content in the body property.
 */
export type IQueuedEnvelopeMsg = {
  body: ISQSMessageBody | string;
  type: QueueType;
};

export enum QueueControlMessageType {
  Start = "Start",
  Pause = "Pause",
}

export type IQueuedControlMsg = {
  queue: QueueType;
  type: QueueControlMessageType;
};

export type QueuePollingOptions = {
  MessageAttributeNames: string[];
  QueueUrl: string;
  MaxNumberOfMessages?: number;
  VisibilityTimeout?: number;
  WaitTimeSeconds?: number;
};

/**
 * ITravelTaskSQSMsg contains a series or command properties that will be acted
 * upon when received from the travel-tasks SQS queue.
 *
 * Ideally there would only be one set of "commands" per record, but that is not
 * enforced.
 */
export type ITravelTaskSQSMsg = {
  // Filters apply to some commands.
  filters?: {
    endDate?: string;
    startDate?: string;
    type?: BookingType;
  };
  ifNoMatchMarkAsExternal?: boolean;
  // (re)project all specified bookingIDs for the given org
  projectBookings?: Record<string, "ALL" | string[]>;
};

export type MessageProcessingService = {
  processMessage: (queueSucker: SQSSeeker, queueMessage: SQS.Message) => Promise<void>;
};

export type SQSSeekerConfig = {
  QUEUE_URL: string;
  hideMessageWhileProcessing?: boolean;
  maxMessagesPerPoll?: number;
  visibilityTimeoutSeconds?: number;
  waitTimeoutSeconds?: number;
};

export type SQSSeekerParams = {
  config: SQSSeekerConfig;
  ctx: IContext;
  messageProcessingService: MessageProcessingService;
  queueService: SQS;
  onFinish?: () => void;
};

export type MessageVisibilityManagerParams = {
  ctx: IContext;
  queue: SQS;
  queueUrl: string;
  visibilityTimeout: number;
};
