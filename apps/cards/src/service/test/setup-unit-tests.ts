import type { SNSEvent, SQSRecord } from "aws-lambda";
import { vi } from "vitest";

import { AWSUtils, Utils as CommonUtils, FeatureTogglesV2, RoleCode, Utils } from "@core/common";
import type { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { MongoInstance, type IDatabaseCreate } from "@core/mongo";
import { QueueType } from "@core/sqs";
import {
  customizeIt,
  Expect,
  LocalDynamoDBHelper,
  Mocks,
  MockSQSClient,
  type AllowedApiRequestTypes,
  type BaseAPITestContext,
  type IApiRequest,
} from "@core/test-utils";
import { CardsDDL } from "@core/test-utils/src/DynamoSchemas";
import { UnitTestRequest } from "@core/test-utils/src/Mocks";

import packageJSON from "../../../package.json";
import { API } from "../api";
import { cardApprovalRequestsCollection } from "../schema";
import { SNSService } from "../snsService";
import swagger from "../swagger.json";
import { MockServiceRequest } from "./utils";

const dynamoHelper = new LocalDynamoDBHelper("cards");

export type CardsTestContext = {
  callSns: (event: SNSEvent) => Promise<void>;
  callSqs: (...records: SQSRecord[]) => Promise<void>;
  snsService: SNSService;
} & BaseAPITestContext<API>;

export const { it, beforeEach } = customizeIt<API, CardsTestContext>();

export const SQS: new (...params: any[]) => AWS.SQS = Mocks.SQS as any;

export const setup = async (context: CardsTestContext, options: { withMongo: boolean }) => {
  const mongoDbName = `cards-test-${Utils.newID()}`;
  const ctx = Mocks.getMockContext({
    service: "test-cards",
    params: {
      Processor: {
        ProcessorProxyClientFactory: Mocks.ProcessorProxyClientFactory,
      },
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
      eventStoreClient: new Mocks.MockEventStoreV1("card", "ID"),
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      SNS: Mocks.SNS,
      CardsProcessorSQS: new MockSQSClient({
        type: QueueType.CardsProcessor,
        name: "cards-processor",
        overrideName: `cards-processor_${process.env.TSID_ENVIRONMENT}`,
        noEnvelope: true,
      }),
      ApplyTemplateChangesSQS: new MockSQSClient({
        type: QueueType.CardsApplyTemplateChanges,
        name: "cards-apply-template-changes",
        overrideName: `cards-apply-template-changes_${process.env.TSID_ENVIRONMENT}`,
        noEnvelope: true,
      }),
      SQS,
      dbClient: dynamoHelper.DBClientFactory(),
      LambdaServiceRequest: MockServiceRequest,
      LambdaApiRequest: MockServiceRequest,
      OpenAPI: swagger,
      IsUnitTest: true,
      featureFlags: {
        getFlagValue: async function () {
          return Promise.resolve(true);
        },
      } as unknown as LaunchDarklyClient,
    },
    useLogger: true,
    mockConfigs: {
      mongodb: {
        privateEndpoint: "mongodb://localhost:27017",
        defaultDatabase: mongoDbName,
      },
    },
  });

  Expect.exists(ctx.params);

  ctx.user.loginID = `test@${ctx.user.orgID}.org`;
  ctx.user.orgID = "f252fde2-fefd-413f-b12b-952ea5e55449";
  ctx.user.roles = [RoleCode.FM, RoleCode.travelArranger];

  if (options.withMongo) {
    const mongoParams: IDatabaseCreate = {
      name: mongoDbName,
      collections: [cardApprovalRequestsCollection],
    };

    await MongoInstance.createDatabase(ctx, mongoParams, true);
  }

  await dynamoHelper.TearDownThenSetup(ctx, CardsDDL);

  vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(true);
  vi.spyOn(AWSUtils, "createDynamoDB").mockImplementation(() =>
    dynamoHelper.DocumentClientFactory(ctx),
  );

  const api = new API(ctx.params);
  const snsService = new SNSService(packageJSON, ctx.params);

  context.ctx = ctx;
  context.api = api;
  context.snsService = snsService;

  context.callAPI = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
    UnitTestRequest.callAPI<T, Q>(api, request, ctx);

  context.callSqs = async (...records: SQSRecord[]): Promise<void> => {
    await api.invoke(
      { Records: records },
      {
        invokeid: CommonUtils.newID(),
        invokedFunctionArn: "x:y:z:MockService:185531107109",
        getRemainingTimeInMillis: () => 100000,
      },
    );
  };

  context.callSns = async (event: SNSEvent) => {
    await snsService.invoke(event, {
      invokeid: CommonUtils.newID(),
      invokedFunctionArn: "x:y:z:MockService:185531107109",
    });
  };

  return async () => {
    vi.restoreAllMocks();

    if (options.withMongo) {
      await MongoInstance.dropDatabase(ctx, mongoDbName);
    }
  };
};

export const teardown = async () => {
  await MongoInstance.close();
  await dynamoHelper.Cleanup();
};
