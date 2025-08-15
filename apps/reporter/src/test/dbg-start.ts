import path from "path";
import * as aws from "aws-sdk";

import {
  S3UtilsV2,
  Utils,
  type IDependencies,
  type ILambdaServiceRequestClass,
} from "@core/common";
import { Mocks } from "@core/test-utils";

import { JobRunner } from "../jobRunner";

const params: IDependencies = {
  // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
  S3: Mocks.S3,
  SQS: aws.SQS,
  LambdaServiceRequest: Mocks.UnitTestRequest as unknown as ILambdaServiceRequestClass,
  s3UtilsV2: new S3UtilsV2(),
};

// insert s3 entries
const ctx = Mocks.getMockContext({
  service: "reporter-tests",
  useLogger: true,
  params: { IsUnitTest: true, ...params },
});
const config = Utils.loadJSON(path.join(__dirname, "job-runner-config.json"));
// eslint-disable-next-line unicorn/prefer-top-level-await
void (async () => {
  if (!ctx.params?.s3UtilsV2 || !ctx.config?.buckets?.config) {
    throw new Error("Missing S3UtilsV2 or config bucket");
  }

  await ctx.params.s3UtilsV2.writeJSONFile(
    ctx.config.buckets.config,
    JobRunner._configFile,
    config,
  );
  await JobRunner.start(params);
})();
