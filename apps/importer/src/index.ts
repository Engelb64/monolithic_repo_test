import aws from "aws-sdk";
import parseArgs from "minimist";

import { S3UtilsV2, Services } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

import { EventStore } from "./EventStore";
import { JobRunner } from "./jobRunner";

const params = {
  S3: aws.S3,
  SQS: aws.SQS,
  dbClient: new DynamoDBClient(),
  eventStoreClient: EventStore.createEventStore(),
  LambdaServiceRequest: Services.LambdaServiceRequest,
  s3UtilsV2: new S3UtilsV2(),
};
JobRunner.start(parseArgs(process.argv.slice(2)), params);
