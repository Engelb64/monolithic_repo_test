/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2018 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import type * as AWS from "aws-sdk";
import _ from "lodash";

import type { IContext } from "@core/common";
import { EventBridge } from "@core/event-bridge";
import { ApiResponse, LambdaApi, type IApiResponse } from "@core/service";

import packageJSON from "../package.json";

export class API extends LambdaApi {
  constructor(dependencies: any) {
    super(packageJSON, dependencies);
    this.checkOrg = false;
    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS
    this.on("GET", "/v3.0/topics", API.getTopics.bind(this));
  }

  private static handleResults(results: AWS.SNS.ListTopicsResponse) {
    let topics = [];
    //Convert response to an array of ARNs.
    if (results) {
      _.forEach(results.Topics, (topic: any) => {
        const [, , , , , topicName] = topic.TopicArn.split(":");
        if (topicName.startsWith("eventbus-")) {
          const parts = topicName.split("-");

          // @ts-expect-error TS2345
          topics.push({
            entityType: parts[1],
            eventType: parts[2],
            topicARN: topic.TopicArn,
          });
        }
      });
      topics = _.sortBy(topics, ["eventType", "entityType"]);
    }
    return topics;
  }

  static async getTopics(event, ctx: IContext): Promise<IApiResponse> {
    // @ts-expect-error TS18048
    const sns: AWS.SNS = new ctx.params.SNS({ region: ctx.config.region });
    try {
      const data = await sns.listTopics({}).promise();
      const topics = API.handleResults(data);
      return ApiResponse.ok(topics);
    } catch (err) {
      ctx.logger.error("Error on getting topics", { error: err });
      return ApiResponse.serverError();
    }
  }

  async onEventBridgeEvent(event: any, ctx: IContext): Promise<IApiResponse> {
    // @ts-expect-error TS18048
    const sns: AWS.SNS = new ctx.params.SNS({ region: ctx.config.region });
    const snsEvent = EventBridge.prepareSNSEvent(ctx, event);
    if (snsEvent?.TopicArn && snsEvent.Message) {
      await sns
        .publish(snsEvent)
        .promise()
        .then((res) => {
          // MessageId will show up as requestid in log
          ctx.logger.verbose(`Sent MessageId ${res["MessageId"]}`, { res });
        })
        .catch((err) => {
          ctx.logger.error("Failed to handle event bridge event", {
            snsEvent,
            error: err,
          });
        });
    }

    return ApiResponse.noContent();
  }
}
