import * as aws from "aws-sdk";
import parseArgs from "minimist";

import { S3UtilsV2, Services, type IDependencies } from "@core/common";

import { JobRunner } from "./jobRunner";

const params: IDependencies = {
  S3: aws.S3,
  SQS: aws.SQS,
  LambdaServiceRequest: Services.LambdaServiceRequest,
  s3UtilsV2: new S3UtilsV2(),
};
JobRunner.start(parseArgs(process.argv.slice(2)), params).catch(console.error);
