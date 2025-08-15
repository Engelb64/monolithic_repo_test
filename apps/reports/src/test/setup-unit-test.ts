import { S3UtilsV2, Services, type IContext, type IDependencies } from "@core/common";
import { Mocks } from "@core/test-utils";

import { API } from "../api";

const UNIT_TEST_ORGID = "UNIT_TEST_ORG";

const params: IDependencies = {
  // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
  S3: Mocks.S3,
  s3UtilsV2: new S3UtilsV2(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  IsUnitTest: true,
};

export const ctx = Mocks.getMockContext({
  service: "reports-tests",
  useLogger: true,
  params,
  mockConfigs: {
    // Make sure we mock the mongodb config even if this test doesn't claim to use mongo
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
    },
  },
});

export function getAPI(context: IContext) {
  const api = new API(context.params);
  context.user.orgID = UNIT_TEST_ORGID;
  return api;
}

export const api = getAPI(ctx);
export const callAPI = (request) => Mocks.UnitTestRequest.callAPI(api, request, ctx);

export const setup = async () => {
  const bucket = ctx.config?.buckets?.reports ?? "";
  const filePath = `private/${UNIT_TEST_ORGID}/statements/2017/december.csv`;
  const data = "some,value";
  await api.params?.s3UtilsV2?.writeFile(bucket, filePath, data);
};
