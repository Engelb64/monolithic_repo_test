/**
 * Name:            lambda.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 */

// Ensure import happens before anything else, so we can instrument the app.
import "dd-trace/init";

import { S3, SNS, SQS } from "aws-sdk";

import { Services, type Lambda } from "@core/common";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { wrapLambdaHandler } from "@core/logger";

import { Service } from "./service";

export type IS3Event = {
  Records: {
    eventName: string;
    s3: {
      bucket: {
        name: string;
      };
      object: {
        key: string;
      };
    };
  }[];
};

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const service = Service.getInstance({
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3,
  SNS,
  SQS,
  featureFlags: new LaunchDarklyClient({ sdkKey: process.env.FEATURE_FLAGS_SDK_KEY }),
});

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (event: IS3Event, context: Lambda.ILambdaContext) => {
    const errors: any[] = [];
    for (const record of event.Records) {
      if (record.eventName === "ObjectCreated:Put" || record.eventName === "ObjectCreated:Copy") {
        try {
          await service.invoke(event, context);
        } catch (ex) {
          errors.push(ex);
        }
      } else {
        // TODO: This is for debugging use. Remove once working...
        const ctx = service.createCtx(context);
        ctx.logger.info("Unhandled eventName", { event });
      }

      if (errors.length > 0) {
        // TODO: This is for debugging use. Remove once working...
        const ctx = service.createCtx(context);
        errors.forEach((error) => ctx.logger.error("Error processing event", { error }));
        throw errors[0];
      }
    }
  },
);
