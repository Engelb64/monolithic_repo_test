import aws from "aws-sdk";

import { getCtx, S3UtilsV2, Services, type IContext, type IDependencies } from "@core/common";
import type { SQSSeeker } from "@core/sqs";

import { EventStore } from "../EventStore";
import { Worker } from "../worker";

function createCIDContext(env: string, params?: IDependencies, requestID?: string): IContext {
  //Create a new context object for this request.
  const ctx: IContext = getCtx(undefined, undefined, undefined, params, requestID);
  ctx.env = env;

  //Environment is derived from the AWS account, which is included in invokedFunctionArn.
  //Once the context is built, the env property will be dev, stage, or prod.
  ctx.logger.set({ env });

  return ctx;
}

const go = async () => {
  const env = "prod";

  console.log("current env: " + env);
  const ctx = createCIDContext(
    env,
    {
      S3: aws.S3,
      SQS: aws.SQS,
      LambdaServiceRequest: Services.LambdaServiceRequest,
      eventStoreClient: EventStore.createEventStore(),
      s3UtilsV2: new S3UtilsV2(),
    },
    "LOCAL_RUNNER_REQUEST_ID_3",
  );

  // ctx.config.buckets.reports = "cid-stage-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5";
  // @ts-expect-error TS18048
  ctx.config.buckets.reports = "cid-prod-reports-bucket-4f8a6548-c194-4cbe-82ac-53fee32ea1e5";

  const exportJob = {
    // requestedByUser:"5c2eb00bef386663b9b015e3",
    requestedByUser: "5f88b881ff6380006e1a141d", // <--- very important for a userID to be FM in that orgID
    type: "exports",
    // type: "changereports",
    parentRequestID: "1fd7176e-86e5-4acc-af6c-91cfe70b4e2d", // <--- previous change report JSON name
    ID: "ed8edb49-6579-435f-9568-696e2a5d6e1a", // <--- Job ID
    subType: "expenses",
    status: "pending",
    orgID: "eb6714dd-1825-403f-b010-e5f112d39797",
    cardProgramType: "",
    format: "csv",
    endDate: "2021-05-31T23:59:59-08:00",
    startDate: "2021-05-01T00:00:00-08:00",
    timeStamp: "2020-10-23T23:48:10.111Z",
    template: "",
    env: "prod",
  };
  ctx.user.orgID = exportJob.orgID;
  try {
    const localWorker = new Worker(ctx);
    await localWorker.processMessage({} as unknown as SQSSeeker, {
      Body: JSON.stringify(exportJob),
    });
    ctx.logger.info("**** sequence complete ****");
  } catch (err) {
    ctx.logger.error("FAILED WITH ERRORS: " + JSON.stringify(err, null, 2));
    throw err;
  }
};

void go();
