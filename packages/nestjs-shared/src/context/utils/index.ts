import { getCurrentInvoke } from "@codegenie/serverless-express";
import { Context } from "aws-lambda";
import { plainToInstance } from "class-transformer";

import { IRequestMeta, Utils } from "@core/common";
import { Trace } from "@core/logger";
import { ApiGateway } from "@core/service";

import { ContextDto, User } from "../context.dto";

const getRequestMeta = (event: any): IRequestMeta => {
  const meta: IRequestMeta = {};

  const eventType = Utils.getEventType(event);
  const { TopicArn } = event?.Records?.[0]?.Sns ?? {};
  const topic = TopicArn?.split(":")?.[5];
  const caller = topic || "SNS Event";

  switch (eventType) {
    case "EventBusEvent":
      meta.caller = caller;
      meta.calledBy = [caller];
      Trace.setTags({
        event_type: eventType,
        sns_topic: topic,
      });
      break;

    case "API":
      meta.caller = event.context?.caller || "API Gateway";
      meta.calledBy = event.context?.calledBy || ["API Gateway"];
      meta.timeout = event.context?.timeout;
      Trace.setTags({
        event_type: eventType,
        http_method: event.httpMethod,
        resource_path: event.resourcePath,
      });
      break;

    default:
      meta.caller = event.context?.caller || "Unknown caller";
      meta.calledBy = event.context?.calledBy || ["Unknown caller"];
      Trace.setTags({
        event_type: eventType,
      });
      break;
  }

  return meta;
};

export type CreateContextProps = {
  context?: Context;
  event?: any;
};

export const createContext = (lambdaContext?: CreateContextProps): ContextDto => {
  const ctx = new ContextDto();
  const eventContext = lambdaContext ?? getCurrentInvoke();
  let { event } = eventContext;
  const { context } = eventContext;

  ctx.lambdaContext = context;

  const lambdaDetails = Utils.parseARN(context.invokedFunctionArn);
  ctx.accountID = lambdaDetails.accountID;
  ctx.alias = lambdaDetails.alias;
  ctx.service = lambdaDetails.resourceID;

  const requestMeta = getRequestMeta(event);
  const requestIDs = ApiGateway.getRequestIDs(event, context);
  ctx.requestID = requestIDs[0]!;

  Trace.setTags({
    alias: ctx.alias,
    service: ctx.service,
    request_id: ctx.requestID,
  });

  ctx.calledBy = requestMeta.calledBy;

  // TODO: Check orgID
  // if (event.checkOrg ?? handler.checkOrg ?? this.checkOrg) {
  //   await LambdaApi.getOrgID(event, ctx);
  // }

  if (ApiGateway.isProxyEvent(event)) {
    event = ApiGateway.convertEvent(event);

    //If we get a status code, that means the JSON wasn't parsable, and we need to return
    //a 400 to the client.
    if (Object.prototype.hasOwnProperty.call(event, "statusCode")) throw event;
  }

  if (event?.context?.user) {
    const userProfile = JSON.parse(Utils.base64Decode(event.context.user));
    if (!userProfile.toggles && userProfile.orgID) {
      // TODO get toggles from dynamo here
    }
    ctx.user = plainToInstance(User, userProfile);

    if (userProfile.roles.includes("CR")) {
      const orgID = event.queryParams?.orgid;

      if (orgID && orgID !== "synthetic" && !Utils.isUUID(orgID)) {
        throw new Error(`Invalid orgid parameter ${orgID}`);
      }

      ctx.user.orgID = orgID;
    }
    Trace.setUser(ctx.user);
  }

  ctx.dryRun = !!event.dryRun;

  if (event.headers?.Authorization) {
    const [, accessToken] = event.headers?.Authorization?.split(" ") ?? [];
    ctx.accessToken = accessToken;
  }

  ctx.headers = event.headers;

  return ctx;
};

export const getCallerUser = (): User => {
  let user = new User();
  const eventContext = getCurrentInvoke();
  let { event } = eventContext;

  if (ApiGateway.isProxyEvent(event)) {
    event = ApiGateway.convertEvent(event);
  }

  if (event?.context?.user) {
    const userProfile = JSON.parse(Utils.base64Decode(event.context.user));
    user = plainToInstance(User, userProfile);
  }

  return user;
};
