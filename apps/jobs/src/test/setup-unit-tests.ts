import { promisify } from "util";
import { expect, vi } from "vitest";

import { RoleCode, S3UtilsV2, UserBase } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { type LambdaApi } from "@core/service";
import { Expect, LocalDynamoDBHelper, Mocks } from "@core/test-utils";
import { EventStoreDDL, JobsDDL } from "@core/test-utils/src/DynamoSchemas";

import * as packageJSON from "../../package.json";
import { API } from "../api";
import { EventStore } from "../EventStore";
import { SNSService } from "../snsService";
import swagger from "../swagger.json";
import { UnitTestRequest } from "./mocks";

export const dynamoHelper = new LocalDynamoDBHelper("jobs");

export const ctx = Mocks.getMockContext({
  service: "test-jobs",
  useLogger: true,
  params: {
    IsUnitTest: true,
    LambdaServiceRequest: UnitTestRequest,
    dbClient: dynamoHelper.DBClientFactory(),
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: Mocks.S3,
    s3UtilsV2: new S3UtilsV2(),
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SNS: Mocks.SNS,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SQS: Mocks.SQS,
    OpenAPI: swagger,
    eventStoreClient: EventStore.createEventStore(),
    // Some of the tests need a real EventStore. TODO: figure out which ones don't.
    // eventStoreClient: new MockEventStoreV1("unused-in-jobs-service", "ID"),
  },
});
Expect.exists(ctx.params);

// instantiate
ctx.user.roles = [RoleCode.FM];
ctx.user.orgID = "UNITTESTORG";
ctx.user = new UserBase(ctx.user);

const configBucket = "MockConfigBucket";

vi.stubEnv("TSID_ENVIRONMENT", ctx.env);
vi.stubEnv("CID_CONFIG_BUCKET", configBucket);

export async function setup() {
  await dynamoHelper.TearDownThenSetup(ctx, EventStoreDDL, JobsDDL);
}

const sqs = new ctx.params.SQS!(true) as unknown as Mocks.SQS;
export const receiveSQSMessage = promisify(sqs.receiveMessage.bind(sqs));
export const deleteSQSMessage = promisify(sqs.deleteMessage.bind(sqs));
// export async function runAfterEach() {
//   const data = await receiveSQSMessage({ VisibilityTimeout: 0 });
//   if (data.Messages.length) {
//     console.log("Found SQS Messages:", data.Messages);
//     const success = await deleteSQSMessage(data.Messages[0]);
//     console.log("Removed message from SQS:", success);
//   }
// }

export function getAPI() {
  Expect.exists(ctx.params);
  return new API(ctx.params) as unknown as LambdaApi;
}

export function getSNSService() {
  return new SNSService(packageJSON, ctx.params);
}

export async function getJobStatus(jobID, expectedStatusCode) {
  const api = getAPI();

  const request: any = {
    httpMethod: "GET",
    url: "/v3.0/{jobID}",
    pathParams: { jobID },
  };
  const response: any = await Mocks.UnitTestRequest.callAPI(api, request, ctx);
  expect(response.statusCode).to.equal(expectedStatusCode);
  return response;
}

export async function updateJobStatus(jobID, requestBody, expectedStatusCode) {
  const api = getAPI();
  const request = {
    httpMethod: "PATCH",
    url: "/v3.0/{jobID}",
    pathParams: { jobID },
    body: requestBody,
  };
  const response: any = await Mocks.UnitTestRequest.callAPI(api, request, ctx);

  expect(response.statusCode).to.equal(expectedStatusCode);
  return response;
}

export async function sendSNSMessage(message, topic: string) {
  const SNSEvent = {
    Records: [
      {
        EventSource: "aws:sns",
        Sns: {
          TopicArn: topic,
          Message: JSON.stringify(message),
        },
      },
    ],
  };
  const lambdaContext = Mocks.LambdaContext;
  const snsService = getSNSService();
  return snsService.invoke(SNSEvent, lambdaContext);
}

export async function createJob(job) {
  const params: any = {
    tableName: "Jobs",
    itemToPut: job,
  };

  await getDBClient(ctx).write(params);
}
