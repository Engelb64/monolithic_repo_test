import {
  vi,
  beforeEach as vitestBeforeEach,
  it as vitestIt,
  type Context,
  type MockInstance,
} from "vitest";

import { RoleCode, S3UtilsV2, type IContext } from "@core/common";
import { MongoInstance } from "@core/mongo";
import {
  Expect,
  LocalDynamoDBHelper,
  Mocks,
  type AllowedApiRequestTypes,
  type IApiCaller,
  type IApiRequest,
} from "@core/test-utils";
import { SftpDDL } from "@core/test-utils/src/DynamoSchemas";

import { API } from "../api";
import { CostCenters } from "../ImportCostCenters";
import { CustomListItems } from "../ImportCustomListItems";
import { ImportMappingRules } from "../ImportMappingRules";
import { UsersImport } from "../ImportUsers";
import type { ExtendedS3Event } from "../interfaces";
import { Service } from "../service";
import { MockServiceRequest, Users } from "./external-services";
import * as TestUtils from "./utils";

export const { UnitTestRequest } = Mocks;
vi.stubEnv("CID_LOG_LEVEL", "error");

export const dynamoHelper = new LocalDynamoDBHelper("sftp");

export type SftpTestContext = {
  callApi: IApiCaller;
  callSns: (event: ExtendedS3Event) => Promise<void>;
  ctx: IContext;
  spies: {
    getIsMappingRules: MockInstance;
    getIsMappingRulesColumnsMatchesFieldID: MockInstance;
    getParseData: MockInstance;
    handleCustomListImport: MockInstance;
    handleDefaultImport: MockInstance;
    handleInvalidFile: MockInstance;
    handleMappingRules: MockInstance;
    importCostCenterVerify: MockInstance;
    importListItems: MockInstance;
    importMappingRulesVerify: MockInstance;
    importUsersVerify: MockInstance;
    replaceS3File: MockInstance;
    verifyListItemsFile: MockInstance;
  };
} & Context;

export const it = vitestIt<SftpTestContext>;

export const beforeEach = vitestBeforeEach<SftpTestContext>;

export const setup = async (context: SftpTestContext) => {
  const ctx = Mocks.getMockContext({
    service: "sftp",
    useLogger: false,
    params: {
      dbClient: dynamoHelper.DBClientFactory(),
      LambdaServiceRequest: MockServiceRequest,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: TestUtils.S3Mock,
      SFTP: TestUtils.SftpMock,
      s3UtilsV2: new S3UtilsV2(),
      IsUnitTest: true,
    },
    mockConfigs: {
      mongodb: {
        privateEndpoint: "mongodb://localhost:27017",
      },
      sftp: {
        serverId: "s-37ace0baee1340e19",
        serverUrl: "stage-sftp.app-center.com",
        role: "STAGE-SFTP-Role",
      },
    },
  });
  Expect.exists(ctx.params);

  const api = new API(ctx.params);
  const service = TestUtils.getService(ctx);

  // Bypass FeatureTogglesV2
  api.createUserToggles = (_orgID: string, mockCtx: IContext): Promise<void> => {
    mockCtx.user.hasToggle = () => true;
    return Promise.resolve();
  };
  service.createUserToggles = (_orgID: string, mockCtx: IContext): Promise<void> => {
    mockCtx.user.hasToggle = () => true;
    return Promise.resolve();
  };

  context.spies = {
    handleInvalidFile: vi.spyOn(service, "handleInvalidFile"),
    handleDefaultImport: vi.spyOn(service, "handleDefaultImport"),
    handleCustomListImport: vi.spyOn(service, "handleCustomListImport"),
    handleMappingRules: vi.spyOn(service, "handleMappingRules"),
    getIsMappingRules: vi.spyOn(service, "getIsMappingRules").mockImplementation(() => false),
    getIsMappingRulesColumnsMatchesFieldID: vi
      .spyOn(service, "getIsMappingRulesColumnsMatchesFieldID")
      .mockImplementation(() => false),
    getParseData: vi.spyOn(service, "getParseData").mockResolvedValue(["test"]),
    replaceS3File: vi.spyOn(Service, "replaceS3File"),
    verifyListItemsFile: vi.spyOn(CustomListItems, "verifyListItemsFile"),
    importListItems: vi.spyOn(CustomListItems, "importListItems"),
    importUsersVerify: vi.spyOn(UsersImport, "verify"),
    importMappingRulesVerify: vi.spyOn(ImportMappingRules, "verify"),
    importCostCenterVerify: vi.spyOn(CostCenters, "verify"),
  };

  context.ctx = ctx;

  context.callSns = async (event: ExtendedS3Event) => {
    await service.invoke(event, {
      awsRequestId: "requestID",
      functionName: "sftp",
      invokedFunctionArn: "x:y:z:aws:" + ctx.env,
    });
  };

  context.callApi = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
    UnitTestRequest.callAPI<T, Q>(api, request, ctx);

  const financeManager = Users.create({
    lastName: "Manager",
    firstName: "Finance",
    roles: [RoleCode.FM],
    costCenterIDs: [
      {
        ID: "Company",
        name: "Company",
      },
    ],
    cards: [{ ID: "id-financemanager-card" }],
  });

  ctx.user.orgID = financeManager.orgID;

  await dynamoHelper.TearDownThenSetup(ctx, SftpDDL);

  vi.stubEnv("CID_LOG_LEVEL", "error");

  return () => {
    vi.restoreAllMocks();
  };
};

export const teardown = async () => {
  await dynamoHelper.Cleanup();
  await MongoInstance.close();
};
