import type { AxiosStatic } from "axios";
import { vi, beforeEach as vitestBeforeEach, it as vitestIt, type Context } from "vitest";

import type { FronteggClient } from "@core/auth-provider";
import type { IContext, IUser } from "@core/common";
import type { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { MongoInstance } from "@core/mongo";
import { UserAuthorizer } from "@core/service";
import {
  Expect,
  Mocks,
  type AllowedApiRequestTypes,
  type IApiCaller,
  type IApiRequest,
} from "@core/test-utils";
import { UnitTestRequest } from "@core/test-utils/src/Mocks";

import { API } from "../api";
import { Mongo } from "../mongo";
import Swagger from "../swagger.json";
import { Users as ServiceUsers } from "../Users";
import { CognitoMock, MockServiceRequest, Users } from "./external-services";
import {
  configBucket,
  fakeOrgID,
  mockAuth0Request,
  mockLoginSettings,
  MockSecretsManager,
  publicKey,
} from "./utils";

export type OauthTestContext = {
  callApi: IApiCaller;
  ctx: IContext;
} & Context;

export const it = vitestIt<OauthTestContext>;

export const beforeEach = vitestBeforeEach<OauthTestContext>;

export const featureFlagsClient = {
  getAllFlags: function () {
    return Promise.resolve({});
  },
  getFlagValue: function () {
    // will override it in tests
    return Promise.resolve(false);
  },
} as unknown as LaunchDarklyClient;

export const setup = async (context: OauthTestContext) => {
  const service = "oauth-tests";
  const ctx = Mocks.getMockContext({
    service,
    useLogger: true,
    params: {
      axios: mockAuth0Request as unknown as AxiosStatic,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      S3: Mocks.S3,
      // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
      SecretsManager: MockSecretsManager,
      LambdaServiceRequest: MockServiceRequest,
      CognitoClient: new CognitoMock(),
      IsUnitTest: true,
      OpenAPI: Swagger,
      featureFlags: featureFlagsClient,
      authProvider: {
        getOrganizationSAMLConfigs: async () =>
          Promise.resolve([{ ssoEndpoint: "https://sso.url" }]),
      } as unknown as FronteggClient,
    },
    mockConfigs: {
      mongodb: {
        privateEndpoint: "mongodb://localhost:27017",
        defaultDatabase: service,
      },
      cognito: {
        global: {
          userPoolID: "us-west-2_FGcrwUhB9",
          keys: [
            {
              kty: "RSA",
              alg: "RS256",
              e: "AQAB",
              n: "3j0_88XyDi7dWnbiwln6ROI-EswooT1oA7Nc4gmKI4hporB4HnWUbMucyl7V0BWsbHxCPasjckGqeMiIff-YNBq2i6Fclq1ItGysDcunFq8hREUmcaYV4Vd8pEYyL3iymw9_vY8zItCwTtcrjDB6E8C1ozDVzLcXVJKD-xgWx50xJqqutpJLSVN0njhiKcDd83VrlPnDtzFeDR59mlIqrbxU_R5cZ7-2hLf05NewF_crs9bSeRAKq3L2rkHNA_xmHCrpq-dkFDCQuW6Cy2dCqkd9ncIACH6sJTsfNof_3NzDbGH364QQBEkp38MmJfxLKY_RFoiyQmslDUt_Jg1knQ",
              use: "sig",
              kid: "Dj/pW5F7oSnamf5hAvY6d5D8QNORh9m61v0V51oBohk=",
            },
            {
              kty: "RSA",
              alg: "RS256",
              e: "AQAB",
              n: "mWh-YTwhEFs6mDulnkmGYGdmLpTwPuIuuHebmCwwgvR55nKxM1-La1TpPc3KaKA4z9IWJ7GSluI5AuqGn3WlVX6NJ5apLo13TFi3056mSsPCpUUzOYYXISce1tqe5SYPqC9LGTHaQqISVv5f7BNV8sj7GQ4_cpSFnZnyq8VF-2vvWsdwaQKcEsnGMomu3b6MvnXCQqDZkaoqsWKpvem-ER1gtkwfxBjsJehCAFzC-4o5wkxDbIPRMZJHCpC8A0MGgm5AM_xQL_Jdm29JTFdoZmdoLoIZSpAErYiOQYRNkh0H77Rt9EYQSTanPf3qjkfSENSsEB1MkBl8U4i5eT0JsQ",
              use: "sig",
              kid: "Z5HeMASbhHMN0f81QTK5bw9zlHOCHbABLqTYtwQOcW4=",
            },
          ],
          clientID: "35qtq9m240csqa1im1b3tbil38",
        },
      },
      sso: {
        global: {
          privateKey:
            "-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEAvmRTKpUzCrGLcQiNE0XmKzBZV1rluJ9IWZggCK+wMQ3j2spp\nCAnjZPOXxmF7NlGElYV7qdFNew8s9wa64h6wfYYrwxfK9Zxn+zknqBFGYaqohKhF\nMX5QwGSfBUhCx0bcU08j2Iutx21t2Dt2icAVkXYEerWClHCbaxKhp35Ibe7eLxG4\n8VEdAyQ2Fier9p/dri3Aw5G1pAiO+1EPBw94RkUDuXvbLAQw4zsAeqWXtJ1DNG3H\nzqOGK7L/gXuMegc+6B8BHz5b5sRIR7s3i7XiOT9CgYVmwQciapTmA74AABUYkomi\nMJlhLQW9agle/az54h84a/bhvQq4LtzqT7PokwIDAQABAoIBAF+t/VmOB0udc+0H\nFhaUbxpPPua2iHGionJcD+UtnYbZayOdyvC+P2eRPznz7T6b8txNa5so0x4/vyIZ\nYLuYHqvGTKHLiDSsOFk5HOPKYqtcXznjcnpv91boej3mVaDdzIWVZPdDIr7xEF21\nbFnHjU8/lvqv0wKUIJbLky+gN/f+UAVaykuH9cpHFghetaJO3s/+nQpfkyOsOY2h\ndppZlu+9B+Zbq3EKou+jDT/NSoOAlW/vDO+7izL16LdqjrwVINMzoacAFqDpRPZh\nwvn938hB0HfOV0UGNU71KibFIsFewqzYsfEOTFwWmB0iNAXVMwbCEXVlAMdrrPV2\nNC+Nr5ECgYEA3iffX0+vtIphQAkIyY2E2zEgyYYZ3dBg9hazo6jib1it9XQwr0d7\ndQb7BqEIPfTmDCpzYWfQ8u7RhnMNhU9W2Rl09Vgos7dXQsj0k83GFqBQuVzIIscS\nLxc5tICmGrFpdbJc8QMldnKt/ZkFwqsDUxti/HQymOwdvLPINnoBsgsCgYEA22Wn\nfYAwhxpSbEH8bVvJYMBWU3Ut7T05Io9KtNC5M3tqFardg1z9a6pVIHuBDgjphYaK\n6CACAX4GQ7NkQZ0nVNIqkGTMaH6GBx9ZsSrp6bldB4iZXKsC/lan8SkuoJlNO/M/\nEaAd1jRYqje89DHx5M3ktLtIRkNotUxfUTDhgJkCgYEAmqDGKWEdu1xWNGwVYbTP\nNIINgDeG6Y2Q77j9cHysnzPqYV5uRJJMrDgfoY2UXwuG1BD4HmRUW8M+s4aBcri2\nioXdkqe6LN0AL8wP8JDZwAX2Kg8afppxXbWcxLaG5y11aiar6lV2Teukj09jYwwF\nVGNLksyOK0KtsBqy0Lg7VeECgYEAjj43+zwzOkSsj5ewi05pH5tT3MQqRJffBTMV\n4mk4ydIIE4g2GcceXsGOc4LfRzQsAvAZ+ylVY5ZLhXU3WPsE1w9znS5dAJqXVuLS\nifUitvABCrNbiyMsy61vMQHcQy9hTa8Fgu3mqkxB+AovLbt78zYyQ6Lw1u05Y+Hi\nIoeojHECgYBU6YTmXG5OlGK0+dmNAtojD/qTLamUsaDTIXEgJMBfRImjwk8ka/Cs\npOCfGtfI7xgJl2g2lbhYoxJ0uWZW5xFdn5SBNG7Z/7UYg6MG4oojvx7iSgvmadwH\nvWZ5GTvmuOrU+qycUhNi1iaiXlOJpDi/vcv2YpRwE5GhuwgHPWDpew==\n-----END RSA PRIVATE KEY-----",
          publicKey:
            "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAvmRTKpUzCrGLcQiNE0Xm\nKzBZV1rluJ9IWZggCK+wMQ3j2sppCAnjZPOXxmF7NlGElYV7qdFNew8s9wa64h6w\nfYYrwxfK9Zxn+zknqBFGYaqohKhFMX5QwGSfBUhCx0bcU08j2Iutx21t2Dt2icAV\nkXYEerWClHCbaxKhp35Ibe7eLxG48VEdAyQ2Fier9p/dri3Aw5G1pAiO+1EPBw94\nRkUDuXvbLAQw4zsAeqWXtJ1DNG3HzqOGK7L/gXuMegc+6B8BHz5b5sRIR7s3i7Xi\nOT9CgYVmwQciapTmA74AABUYkomiMJlhLQW9agle/az54h84a/bhvQq4LtzqT7Po\nkwIDAQAB\n-----END PUBLIC KEY-----",
        },
      },
    },
  });

  Expect.exists(ctx.params);

  const api = new API(ctx.params);

  process.env.CID_LOG_LEVEL = "info";
  process.env.CID_CONFIG_BUCKET = configBucket;
  process.env.FRONTEGG_API_CLIENT_ID = "test-frontegg-client-id";

  vi.spyOn(UserAuthorizer, "getUserForAuthorizer").mockImplementation((id) =>
    Promise.resolve(Users.getByID(id)),
  );

  vi.spyOn(ServiceUsers, "getUsersByLoginID").mockResolvedValue([
    { ...Users.allUsers[0], orgID: fakeOrgID },
  ] as IUser[]);

  context.ctx = ctx;
  context.callApi = async <T = unknown, Q = AllowedApiRequestTypes>(request: IApiRequest<Q>) =>
    UnitTestRequest.callAPI<T, Q>(api, request, ctx);

  if (await MongoInstance.databaseExists(ctx, service)) {
    await MongoInstance.dropDatabase(ctx, service);
  }

  const wrapper = await Mongo.getLoginSettingsWrapper(ctx, service);
  await wrapper.insert(mockLoginSettings);

  //Now put the config into our mock S3 so the other tests can run.
  const auth0config = {
    baseURI: "https://packmule.auth0.com",
    clientID: "zJ6ZjEQqH3c3Bgf6ogNXSZU7",
    clientSecret: "vGKjsD82sGFhP5_KC9EQRtYxuwjKYCJ4lktc6y0GWGOD0-M",
    domain: "packmule.auth0.com",
  };
  let params = {
    Bucket: configBucket,
    Key: "auth0-config.json",
    Body: Buffer.from(JSON.stringify(auth0config)),
  };

  const s3 = new Mocks.S3({ region: "us-west-2" });
  await s3.putObject(params).promise();

  params = {
    Bucket: configBucket,
    Key: "auth0.pem",
    Body: Buffer.from(publicKey),
  };

  await s3.putObject(params).promise();

  //Make sure it was added to the bucket properly.
  await s3.getObject({ Bucket: configBucket, Key: "auth0.pem" }).promise();

  return async () => {
    vi.restoreAllMocks();

    // shall we use hard delete here? because if removed this way, item in mongo is marked _deleted
    // not found anymore by endpoint, however when created manually from mongoDB, test is passing
    await wrapper.hardDeleteByID(fakeOrgID);
  };
};

export const teardown = async () => {
  await MongoInstance.close();
};
