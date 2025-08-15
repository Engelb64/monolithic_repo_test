import fs from "fs";
import { promisify } from "util";
import { vi, beforeEach as vitestBeforeEach, it as vitestIt, type Context } from "vitest";

import { S3UtilsV2, Utils, type IContext } from "@core/common";
import { LocalDynamoDBHelper, Mocks } from "@core/test-utils";
import { EventStoreDDL } from "@core/test-utils/src/DynamoSchemas";

import { EventStore } from "../EventStore";
import { fm, MockRequest } from "./utils";

const dynamoHelper = new LocalDynamoDBHelper("importer");

export type ImporterTestContext = {
  ctx: IContext;
  deleteSQSMessage: (params: { QueueUrl: string; ReceiptHandle: string }) => Promise<unknown>;
  fileToS3: string;
  receiveSQSMessage: (params: unknown) => Promise<{ Messages: any[] }>;
  sendSQSMessage: (params: unknown) => Promise<unknown>;
} & Context;

export const it = vitestIt<ImporterTestContext>;

export const beforeEach = vitestBeforeEach<ImporterTestContext>;

export const setup = async (context: ImporterTestContext) => {
  const ctx = Mocks.getMockContext({
    service: "importer-tests",
    useLogger: true,
    params: {
      IsUnitTest: true,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      SQS: Mocks.SQS,
      dbClient: dynamoHelper.DBClientFactory(),
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      SNS: Mocks.SNS,
      eventStoreClient: EventStore.createEventStore(),
      LambdaServiceRequest: MockRequest,
      s3UtilsV2: new S3UtilsV2(),
    },
  });

  ctx.user = fm;

  const configBucket = "MockConfigBucket";

  vi.stubEnv("CID_DB_ENV", "dev");
  vi.stubEnv("CID_LOG_LEVEL", "error");
  vi.stubEnv("TSID_ENVIRONMENT", ctx.env);
  vi.stubEnv("CID_CONFIG_BUCKET", configBucket);

  await dynamoHelper.TearDownThenSetup(ctx, EventStoreDDL);

  // @ts-expect-error TS18048
  const sqs = new ctx.params.SQS() as Mocks.SQS;

  const bucket = "cid-dev-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f";
  // @ts-expect-error TS18048
  const s3 = new ctx.params.S3();
  await s3.createBucket({ Bucket: bucket }).promise();

  // add correct file for test
  const fileName = "users.csv";
  const fileToS3 = `${Utils.newID()}/${fileName}`;
  const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
  const fileKey = `users/${fileToS3}`;
  // @ts-expect-error TS18048
  await ctx.params.s3UtilsV2.writeFile(bucket, fileKey, buffer);

  context.ctx = ctx;
  context.fileToS3 = fileToS3;
  context.receiveSQSMessage = promisify(sqs.receiveMessage.bind(sqs));
  context.deleteSQSMessage = promisify(sqs.deleteMessage.bind(sqs));
  context.sendSQSMessage = promisify(sqs.sendMessage.bind(sqs));

  return () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  };
};

export const teardown = async () => {
  await dynamoHelper.Cleanup();
};
