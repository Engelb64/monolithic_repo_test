import * as aws from "aws-sdk";

import { S3UtilsV2, Services, type IDependencies } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

import { EventStore } from "./EventStore";
import { JobRunner } from "./jobRunner";

const params: IDependencies = {
  S3: aws.S3,
  SQS: aws.SQS,
  LambdaServiceRequest: Services.LambdaServiceRequest,
  dbClient: new DynamoDBClient(),
  eventStoreClient: EventStore.createEventStore(),
  s3UtilsV2: new S3UtilsV2(undefined, { httpOptions: { timeout: 300000 } }),
};

void JobRunner.start(params);
