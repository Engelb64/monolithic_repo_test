import type { SNS } from "aws-sdk";
import { vi, beforeEach as vitestBeforeEach, it as vitestIt, type Context } from "vitest";

import { AWSUtils, type IContext } from "@core/common";
import { Expect, LocalDynamoDBHelper, Mocks } from "@core/test-utils";
import { WebHookTransactionDDL } from "@core/test-utils/src/DynamoSchemas";

export type CreditQueueConsumerTestContext = {
  ctx: IContext;
  dynamoHelper: LocalDynamoDBHelper;
} & Context;

const dynamoHelper = new LocalDynamoDBHelper("credit-queue-consumer");

export const it = vitestIt<CreditQueueConsumerTestContext>;

export const beforeEach = vitestBeforeEach<CreditQueueConsumerTestContext>;

export const setup = async (context: CreditQueueConsumerTestContext) => {
  const ctx = Mocks.getMockContext({
    service: "credit-queue-consumer-tests",
    useLogger: true,
    params: {
      IsUnitTest: true,
      DocumentClientFactory: dynamoHelper.DocumentClientFactory.bind(dynamoHelper),
      Processor: {
        ProcessorProxyClientFactory: Mocks.ProcessorProxyClientFactory,
      },
    },
  });

  Expect.exists(ctx.params);

  vi.spyOn(AWSUtils, "createSNS").mockImplementation(() => Mocks.SNS as unknown as SNS);

  await dynamoHelper.TearDownThenSetup(ctx, WebHookTransactionDDL);

  context.ctx = ctx;
  context.dynamoHelper = dynamoHelper;

  return () => {
    vi.restoreAllMocks();
  };
};

export const teardown = async () => {
  await dynamoHelper.Cleanup();
};
