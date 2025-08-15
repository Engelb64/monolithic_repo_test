// FIXME: there are legacy test functions with too many params. These need to be refactored out.
// FIXME: we create shadow api and ctx properties that cause test interactions with feature toggle tests. These need to be fixed.
/* eslint-disable max-params, @typescript-eslint/no-shadow ,@typescript-eslint/no-misused-promises, @typescript-eslint/unbound-method */
import { promisify } from "util";

import { S3UtilsV2, type IContext, type Lambda } from "@core/common";
import { Mocks } from "@core/test-utils";

import packageJSON from "../../package.json";
import { API } from "../api";
import swagger from "../swagger.json";

export type ISnapshot = {
  ID: string;
  orgID: string;
  userID: string;
};

export type ICostCenterSnapshot = {
  archived: boolean;
  lastEventTimeStamp: string;
  name: string;
  externalID?: string;
  parentID?: string;
} & ISnapshot;

const configBucket = "MockConfigBucket";
process.env.CID_LOG_LEVEL = "error";
process.env.CID_DB_ENV = "dev";
process.env.TSID_ENVIRONMENT = "dev";
process.env.CID_CONFIG_BUCKET = configBucket;

export const ctx = Mocks.getMockContext({
  service: "test-cost-centers",
  params: {
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: Mocks.S3,
    s3UtilsV2: new S3UtilsV2(),
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SNS: Mocks.SNS,
    OpenAPI: swagger,
    IsUnitTest: true,
  },
  useLogger: true,
  mockConfigs: {
    // Make sure we mock the mongodb config even if this test doesn't claim to use mongo
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
    },
  },
});

export const lambdaContext: Lambda.ILambdaContext = {
  awsRequestId: "requestID",
  functionName: packageJSON.name,
  invokedFunctionArn: "x:y:z:bruce:" + ctx.env,
};

export enum CharacterLimit {
  firstName = 15,
  lastName = 20,
  address = 30,
}

(Mocks.S3.prototype as any).getSignedUrlPromise = promisify(Mocks.S3.prototype.getSignedUrl);

(Mocks.S3.prototype as any).deleteObject = (params, done?: any) => {
  if (!done) return { promise: () => promisify(Mocks.S3.prototype.deleteObject) };
};

(Mocks.SNS.prototype as any).publish = (params, done?: any) => {
  if (!done) return { promise: () => promisify(Mocks.SNS.prototype.publish) };
};

export const getAPI = () => {
  return new API(ctx.params);
};

export const api = getAPI();

export const allOrgCostCenters = [
  {
    spenders: [],
    name: "Costy McCosterson",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child",
    archived: false,
  },
  {
    spenders: [],
    name: "extra Child 3",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra child 3",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child 4",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child 6",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child 7",
    archived: true,
  },
  {
    spenders: [],
    name: "Extra Child 8",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child 9",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child 10",
    archived: false,
    parentID: "root",
  },
  {
    spenders: [],
    name: "Extra Child 11",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child 12",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child 13",
    archived: false,
  },
  {
    spenders: [],
    name: "Extra Child 15",
    archived: false,
  },
];

export function getBucketName() {
  return "cid-dev-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f";
}

export class S3 {
  static async getObject(params) {
    return new Promise((resolve, reject) => {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      s3.getObject(params, (err, data) => {
        return err ? reject(err) : resolve(data);
      });
    });
  }

  static async putObject(params) {
    return new Promise((resolve, reject) => {
      const s3 = new Mocks.S3({ region: "us-west-2" });
      s3.putObject(params, (err) => {
        return err ? reject(err) : resolve(true);
      });
    });
  }
}

export const callAPI = async (
  api: any,
  httpMethod: string,
  url: string,
  options: any,
  ctx: IContext,
) => {
  const request = new Mocks.UnitTestRequest(api, httpMethod, url, ctx as any);
  request.showLogs = false;
  if (options.queryParams) request.queryParams = options.queryParams;
  if (options.pathParams) request.pathParams = options.pathParams;
  if (options.body) request.body = options.body;
  return await request.send();
};
