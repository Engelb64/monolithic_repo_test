// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import { getEnvVar, getLogger, makeDynamoCDCHandler } from "@core/cdc";
import { createS3, createSNS } from "@core/common/src/classes/AWSUtils";
import { wrapLambdaHandler } from "@core/logger";

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  makeDynamoCDCHandler({
    expectedTableName: "Cards",
    relevantEventPropertyPaths: ["ID", "templateID", "cardBehavior"],
    additionalKeys: ["ID", "orgID", "cardReferenceID"],
    env: getEnvVar("TSID_ENVIRONMENT"),
    s3: createS3(),
    s3Bucket: getEnvVar("CDC_CARDS_S3_BUCKET"),
    sns: createSNS(),
    snsTopic: getEnvVar("CDC_CARDS_SNS_ARN"),
    logger: getLogger(),
  }),
);
