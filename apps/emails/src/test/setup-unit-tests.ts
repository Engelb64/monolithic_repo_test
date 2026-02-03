import { DocumentClient } from "aws-sdk/clients/dynamodb";
import { vi, beforeEach as vitestBeforeEach, it as vitestIt, type Context } from "vitest";

import { S3UtilsV2, type IContext, type IDependencies } from "@core/common";
import type { ConfigRecord } from "@core/common/src/classes/Config";
import type {
  FeatureFlag,
  FeatureFlagContext,
  LaunchDarklyClient,
} from "@core/feature-flags/src/server";
import { Mocks } from "@core/test-utils";

import { domainsToIgnore, fakeDbGet, fakeDbPut, FakeS3, MockServiceRequest, smtp } from "./utils";

export type EmailsTestContext = {
  getCtx: (configs?: Record<string, ConfigRecord>, params?: IDependencies) => IContext;
} & Context;

export const it = vitestIt<EmailsTestContext>;

export const beforeEach = vitestBeforeEach<EmailsTestContext>;

export const setup = (context: EmailsTestContext) => {
  context.getCtx = (configs: Record<string, ConfigRecord> = {}, params = {}) => {
    return Mocks.getMockContext({
      service: "emails-tests",
      useLogger: true,
      params: {
        // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
        S3: FakeS3,
        LambdaServiceRequest: MockServiceRequest,
        s3UtilsV2: new S3UtilsV2(),
        IsUnitTest: true,
        featureFlags: {
          getAllFlags: async function () {
            return Promise.resolve({});
          },
          getFlagValue: async function <T extends FeatureFlag>(
            _featureFlagContext: FeatureFlagContext,
            key: T,
          ) {
            if (key === "kill-switch-disable-notifications") {
              return Promise.resolve(false);
            }
            return Promise.resolve({});
          },
        } as unknown as LaunchDarklyClient,
        ...params,
      },
      mockConfigs: {
        "emails/domains-to-ignore": domainsToIgnore,
        smtp,
        ...configs,
      },
    });
  };

  vi.spyOn(DocumentClient.prototype, "get").mockImplementation(fakeDbGet);
  vi.spyOn(DocumentClient.prototype, "put").mockImplementation(fakeDbPut);

  return () => {
    vi.restoreAllMocks();
  };
};
