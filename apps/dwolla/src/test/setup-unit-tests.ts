import * as dwolla from "dwolla-v2";
import { vi, beforeEach as vitestBeforeEach, it as vitestIt, type MockInstance } from "vitest";
import winston from "winston";

import { Utils, type IContext, type IDependencies, type SecretsUtils } from "@core/common";
import {
  MongoInstance,
  type ICollectionCreate,
  type IDatabaseCreate,
  type IMongoConfig,
} from "@core/mongo";
import { QueueType } from "@core/sqs/src/types";
import {
  Expect,
  LocalDynamoDBHelper,
  Mocks,
  MockSQSClient,
  testLog,
  type BaseAPITestContext,
} from "@core/test-utils";
import { getMockContext } from "@core/test-utils/src/Mocks";

import { MongoDwollaTransfer } from "../MongoDwollaTransfer";
import { dwollaTransferCollection } from "../schema";
import { MockDwollaClient } from "./mocks";
import { MockServiceRequest } from "./utils";

export const dynamoHelper = new LocalDynamoDBHelper("dwolla");

type TDwollaClientFactory = (options: {
  key: string;
  secret: string;
  environment?: "production" | "sandbox";
}) => dwolla.Client;

export type DwollaTestContext = BaseAPITestContext & {
  DwollaClient: TDwollaClientFactory;
  loggerErrorSpy: MockInstance;
  mongo: MongoDwollaTransfer;
  orgID: string;
  webhookSignSecret: string;
};

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<DwollaTestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<DwollaTestContext>;

export async function setup(
  context: DwollaTestContext,
  options?: { logFileName?: string; withMongo?: boolean | ICollectionCreate[] },
) {
  const withMongo = options?.withMongo ?? false;

  context.webhookSignSecret = "w3bh00k";

  let apiKey = "master";
  let apiSecret = "s3cr3t";

  let dwollaClient: TDwollaClientFactory;
  if (process.env["TSID_DWOLLA_KEY"]) {
    testLog("Using Dwolla sandbox client...");
    Expect.exists(
      process.env.TSID_DWOLLA_KEY,
      "Missing env var TSID_DWOLLA_KEY. Please set this value from your Dwolla sandbox account.",
    );
    Expect.exists(
      process.env.TSID_DWOLLA_SECRET,
      "Missing env var TSID_DWOLLA_SECRET. Please set this value from your Dwolla sandbox account.",
    );
    apiKey = process.env.TSID_DWOLLA_KEY;
    apiSecret = process.env.TSID_DWOLLA_SECRET;
    dwollaClient = (p) => new dwolla.Client(p);
  } else {
    dwollaClient = (p) => new MockDwollaClient(p) as unknown as dwolla.Client;
  }

  // Use a unique mongodb database name for each test
  const mongoDbName = `dwolla-test-${Utils.newID()}`;

  const mockConfigs = {
    // Make sure we mock the mongodb config even if this test doesn't claim to use mongo
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
      defaultDatabase: mongoDbName,
    } as IMongoConfig,
  };

  const params: IDependencies = {
    LambdaServiceRequest: MockServiceRequest,
    MongoInstance: withMongo ? new MongoInstance(undefined, mongoDbName) : undefined,
    dbClient: dynamoHelper.DBClientFactory(),
    SecretsUtils: {
      get: <T>(_ctx: IContext, key: string) => {
        switch (key) {
          case "dev-dwolla-api":
            return Promise.resolve({
              apiKey,
              apiSecret,
              environment: "sandbox",
              webhookSignSecret: context.webhookSignSecret,
            } as T);

          default:
            throw new Error(`SecretUtils.get() called in unit test for unknown secret: ${key}`);
        }
      },
    } as unknown as SecretsUtils,
    DwollaClient: dwollaClient,
    DwollaTransferClient: new MockSQSClient({
      type: QueueType.DwollaTransfer,
      name: `dwolla-transfer-${Utils.newID()}`,
    }),
    // @ts-expect-error TS2322 stub will be added in beforeEach()
    SNS: Mocks.SNS,
    IsUnitTest: true,
  };

  const ctx = getMockContext({
    service: "dwolla-tests",
    useLogger: false,
    params,
    mockConfigs,
  });
  Expect.exists(ctx.params);

  // log to files, instead of stdout
  if (options?.logFileName) {
    const logger = ctx.logger as unknown as winston.Winston;
    logger.clear();
    logger.add(winston.transports.File, {
      filename: options.logFileName,
    });
  }

  context.loggerErrorSpy = vi.spyOn(ctx.logger, "error");

  context.ctx = ctx;
  context.orgID = ctx.user.orgID;

  if (withMongo) {
    // Set up (recreate) the MongoDB database and collection(s)
    const mongoParams: IDatabaseCreate = {
      name: mongoDbName,
      collections: withMongo === true ? [dwollaTransferCollection] : withMongo,
    };
    await MongoInstance.createDatabase(ctx, mongoParams, true);

    context.mongo = new MongoDwollaTransfer(ctx);
  }

  // Return a clean-up function
  return async () => {
    // Erase any left-over SQS queued records
    (ctx.params!.DwollaTransferClient as MockSQSClient).queuedRecords = [];

    if (withMongo) {
      //   await context.mongo.deleteAllTransfers();
      // Destroy this test's unique mongodb database
      await MongoInstance.dropDatabase(ctx, mongoDbName);
    }

    vi.restoreAllMocks();
  };
}

export async function teardown() {
  await dynamoHelper.Cleanup();
  // Close mongodb connection or it won't let the unit test process exit.
  await MongoInstance.close();
}
