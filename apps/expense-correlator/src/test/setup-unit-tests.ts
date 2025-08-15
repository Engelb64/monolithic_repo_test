import { vi } from "vitest";

import { nullProjector } from "@core/dynamodb";
import { QueueType } from "@core/sqs";
import { getTestAPI, Mocks, MockSQSClient } from "@core/test-utils";
import { MockEventStoreV1 } from "@core/test-utils/src/Mocks";

import { API } from "../api";
import { EventStore } from "../EventStore";

export const { UnitTestRequest } = Mocks;

vi.stubEnv("CID_LOG_LEVEL", "error");

export const SQS = new MockSQSClient({
  type: QueueType.Level2Data,
  name: "level2-data-processor.fifo",
});

const params = {
  dbClient: undefined, // Should not need DynamoDB for unit tests
  IsUnitTest: true,
  eventStoreClient: new MockEventStoreV1(
    EventStore.ENTITY_TYPE,
    "orgID",
    "EventStore",
    nullProjector,
  ),
  ReceiptsDataProcessorClient: new MockSQSClient({
    type: QueueType.ReceiptsDataProcessor,
    name: "receipts-automation-data-processor",
  }),
};
export const ctx = Mocks.getMockContext({
  service: "test-expense-correlator",
  params,
  useLogger: false,
});

export const api = getTestAPI(API, ctx.params!, ctx);

export function setup() {
  // TODO: Bring ctx, params, api into this function for per-test context isolation

  return () => {
    // Erase any left-over SQS queued records
    (ctx.params!.ReceiptsDataProcessorClient as MockSQSClient).queuedRecords = [];
    vi.restoreAllMocks();
  };
}
