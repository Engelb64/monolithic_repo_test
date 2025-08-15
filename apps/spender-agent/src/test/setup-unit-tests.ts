import { vi, beforeEach as vitestBeforeEach, it as vitestIt, type Context } from "vitest";

import { AWSUtils, S3UtilsV2, type IContext } from "@core/common";
import {
  Expect,
  LocalDynamoDBHelper,
  Mocks,
  type AllowedApiRequestTypes,
  type IApiCaller,
  type IApiRequest,
} from "@core/test-utils";
import { FeatureTogglesDDL, SpendDataDDL } from "@core/test-utils/src/DynamoSchemas";
import { UnitTestRequest } from "@core/test-utils/src/Mocks";

import * as Lambda from "../lambda";
import MockReceiptParser from "../lib/ocr-clients/MockReceiptParser";
import { API } from "../lib/services/api";
import { MockServiceRequest } from "./utils";

export type SpenderAgentTestContext = {
  callApi: IApiCaller;
  ctx: IContext;
} & Context;

export const it = vitestIt<SpenderAgentTestContext>;

export const beforeEach = vitestBeforeEach<SpenderAgentTestContext>;

const dynamoHelper = new LocalDynamoDBHelper("spender-agent");

export const setup = async (context: SpenderAgentTestContext, options: { withDynamo: boolean }) => {
  const ctx = Mocks.getMockContext({
    service: "spender-agent-tests",
    useLogger: true,
    params: {
      dbClient: options.withDynamo ? dynamoHelper.DBClientFactory() : undefined,
      LambdaServiceRequest: MockServiceRequest,
      ReceiptParsingService: MockReceiptParser,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
      ServiceName: "mock",
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      SNS: Mocks.SNS,
      S3Utils: new S3UtilsV2(),
      IsUnitTest: true,
    },
  });

  Expect.exists(ctx.params);

  ctx.user.orgID = "MOCK_ORG";
  ctx.user.ID = "MOCK_USER_ID";
  ctx.user.loginID = "test@unit-test.domain";
  ctx.user.firstName = "Unit";
  ctx.user.lastName = "Test";

  vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");
  vi.stubEnv("CID_LINK_EXPIRATION_DURATION", "60");
  vi.stubEnv("CID_RECEIPT_BUCKET", "MockReceiptBucket");
  vi.stubEnv("TSID_ENVIRONMENT", ctx.env);

  Lambda.injectDependencies(ctx.params);

  if (options.withDynamo) {
    await dynamoHelper.TearDownThenSetup(ctx, SpendDataDDL, FeatureTogglesDDL);

    vi.spyOn(AWSUtils, "createDynamoDB").mockImplementation(() =>
      dynamoHelper.DocumentClientFactory(ctx),
    );
  }

  const configBucket = ctx.config.buckets?.config;
  const fileName = "ocr-third-party-config.json";

  //Now put the config into our mock S3 so the other tests can run.
  const ocrServicesConfig = {
    services: {
      mock: {
        apiKey: "Fu Bar Baz",
        baseURL: "https://local.unit-test.domain",
      },
    },
  };

  const params = {
    Bucket: configBucket,
    Key: fileName,
    Body: Buffer.from(JSON.stringify(ocrServicesConfig)),
  };

  const s3 = new Mocks.S3({ region: "us-west-2" });
  await s3.putObject(params).promise();

  const api = new API(ctx.params);

  context.ctx = ctx;
  context.callApi = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
    UnitTestRequest.callAPI<T, Q>(api, request, ctx);

  return () => {
    vi.restoreAllMocks();
  };
};

export const teardown = async () => {
  await dynamoHelper.Cleanup();
};
