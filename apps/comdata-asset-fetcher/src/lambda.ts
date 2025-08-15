import * as AWS from "aws-sdk";

import { S3UtilsV2, Services, type Api, type Lambda } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import { Service } from "./service";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const service = new Service(packageJSON, {
  CloudWatchEvents: AWS.CloudWatchEvents,
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3: AWS.S3,
  s3UtilsV2: new S3UtilsV2(),
});

//
//This method is the entry point into the service. It is invoked by the Lambda runtime.
//
async function wrappedHandler(event: Api.IRequest, context: Lambda.ILambdaContext) {
  return await service.invoke(event, context);
}

export const handler = wrapLambdaHandler(wrappedHandler);
