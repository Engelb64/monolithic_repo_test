// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import { Client } from "@opensearch-project/opensearch";
import type { APIGatewayProxyEventV2, SNSEvent } from "aws-lambda";
import { S3 } from "aws-sdk";

import { Services, Utils, type Lambda } from "@core/common";
import { wrapLambdaHandler } from "@core/logger";

import packageJSON from "../package.json";
import { API } from "./api";
import { MonitoringService } from "./monitoring/MonitoringService";
import { SNSService } from "./sns";
import OpenAPI from "./swagger.json";

// Make sure we use only a single instance of our API so we don't trigger the
// file descriptor leak described at https://bahr.dev/2021/06/03/lambda-emfile/
const dependencies = {
  LambdaServiceRequest: Services.LambdaServiceRequest,
  S3,
  ElasticClient: Client,
  OpenAPI,
};
const snsService = new SNSService(packageJSON, dependencies);
const api = new API(dependencies);

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (event: APIGatewayProxyEventV2 | SNSEvent, context: Lambda.ILambdaContext) => {
    if (event["action"] === "checkStatus") {
      const monitoringService = new MonitoringService(packageJSON, dependencies);
      return monitoringService.invoke(event, context);
    }

    const eventType = Utils.getEventType(event);

    switch (eventType) {
      case "EventBusEvent":
        return await snsService.invoke(event as SNSEvent, context);

      default:
        return await api.invoke(event, context);
    }
  },
);
