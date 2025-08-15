import { Client } from "@opensearch-project/opensearch";
import { type Context as LambdaContext, type SNSEvent } from "aws-lambda";
import * as AWS from "aws-sdk";

import { Services } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { wrapLambdaHandler } from "@core/logger";

import { MongoRepository } from "./repository/MongoRepository";
import { SNSService } from "./snsService";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const snsService = SNSService.instance({
  LambdaServiceRequest: Services.LambdaServiceRequest,
  ElasticClient: Client,
  dbClient: new DynamoDBClient(),
  S3: AWS.S3,
  SNS: AWS.SNS,
});

//
//This method is the entry point into the service. It is invoked by the Lambda runtime.
//
export const wrappedHandler = async (event: SNSEvent, context: LambdaContext) => {
  try {
    await snsService.invoke(event, context);
  } catch (err) {
    return err;
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([MongoRepository.closeInstance()]);
  }
};
export const handler = wrapLambdaHandler(wrappedHandler);
