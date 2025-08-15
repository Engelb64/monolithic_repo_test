import { applyPatch, type Operation } from "fast-json-patch";
import _ from "lodash";

import { type IGroupEvent } from "@core/center-sdk";
import { ApiResponse, Time, type Api, type IApiResponse, type IContext } from "@core/common";
import { toMongoUUID, type MongoUUID } from "@core/mongo";
import { Validators } from "@core/service";

import { MongoGroupEvent, type IFindGroupEventParams } from "./MongoGroupEvent";

export class GroupEvent {
  static async createGroupEvent(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose("Creating a new groupEvent.");

    const body = request.requestBody;
    ctx.logger.verbose("Validating request...");
    const errors = Validators.SchemaValidator.validate(body, ctx.params?.OpenAPI.definitions);
    if (errors.length !== 0) {
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }

    if (body.ID) {
      return ApiResponse.invalidRequest("New groupEvents cannot have an ID.");
    }
    if (body.creatorUserID) {
      return ApiResponse.invalidRequest("New groupEvents cannot specify a creatorUserID.");
    }
    if (body.orgID) {
      return ApiResponse.invalidRequest("New groupEvents cannot specify an orgID.");
    }
    if (!body.public && !body.sharedWithUsers) {
      return ApiResponse.invalidRequest("Non-public events should specify users with access");
    }

    const mongo = new MongoGroupEvent(ctx, ctx.user.orgID);
    body.creatorUserID = ctx.user.ID;

    // This might throw a "failed validation" error, but that's technically
    // a problem with us not handling things properly in the code, so we
    // don't want to report it as an invalid request
    const event = await mongo.createGroupEvent(body);
    return ApiResponse.created(event);
  }

  static async getGroupEvents(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { queryParams } = request;
    ctx.logger.verbose("Finding the requested groupEvents.", { queryParams });

    const query: IFindGroupEventParams = {};
    if (queryParams?.creatoruserid) {
      if (queryParams?.creatoruserid !== ctx.user.ID && !ctx.callerHasAdminAccess()) {
        return ApiResponse.notFound();
      }
      query.creatorUserID = queryParams?.creatoruserid;
      query.sharedWithUserID = queryParams?.creatoruserid;
    } else {
      // Default to "find all events I created and events that I have access to"
      query.creatorUserID = ctx.user.ID;
      query.sharedWithUserID = ctx.user.ID;
    }

    if (queryParams?.startdate) {
      query.startDateTime = Time.parseDate(queryParams.startdate)?.toJSDate();
    }
    if (queryParams?.enddate) {
      query.endDateTime = Time.parseDate(queryParams.enddate)?.endOf("day").toJSDate();
    }
    if (query?.endDateTime && query?.startDateTime && query.endDateTime <= query.startDateTime) {
      return ApiResponse.invalidRequest("startdate must be before enddate");
    }
    query.public = queryParams?.public === undefined || queryParams.public === "true";

    const mongo = new MongoGroupEvent(ctx, ctx.user.orgID);
    const events = await mongo.findGroupEvents(query);
    return ApiResponse.ok(events);
  }

  static async getGroupEventByID(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const eventID = request.pathParams?.eventID;
    if (!eventID) {
      throw ApiResponse.parameterRequired("eventID");
    }
    ctx.logger.verbose("Getting the requested groupEvent.", { eventID });

    const mongo = new MongoGroupEvent(ctx, ctx.user.orgID);
    const event = await mongo.getGroupEventByID(eventID);

    if (!event) {
      ctx.logger.verbose("GroupEvent does not exist in the system.");
      throw ApiResponse.notFound();
    }
    if (
      ctx.user.ID !== event.creatorUserID &&
      !event.public &&
      !ctx.callerHasAdminAccess() &&
      !event.sharedWithUsers?.includes(ctx.user.ID)
    ) {
      return ApiResponse.notFound();
    }

    return ApiResponse.ok(event);
  }

  static async patchGroupEvent(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const eventID = request.pathParams?.eventID;
    if (!eventID) {
      throw ApiResponse.parameterRequired("eventID");
    }

    let eventMUUID: MongoUUID;
    try {
      eventMUUID = toMongoUUID(eventID);
    } catch {
      return ApiResponse.invalidRequest("eventID is not a valid UUID");
    }

    const body = request.requestBody;
    if (!body || _.isEmpty(body)) {
      ctx.logger.error("PATCH contains no or empty body");
      return ApiResponse.invalidRequest("No body provided");
    }

    let operations: Operation[];
    if (Array.isArray(body)) {
      operations = body;
    } else if (_.isObjectLike(body)) {
      operations = [body];
    } else {
      ctx.logger.error("PATCH contains invalid body", { body });
      return ApiResponse.invalidRequest("Malformed PATCH body provided");
    }

    const mongo = new MongoGroupEvent(ctx, ctx.user.orgID);
    const query: IFindGroupEventParams = {
      ID: eventMUUID,
    };

    const events = await mongo.findGroupEvents(query);
    if (events.length != 1) {
      return ApiResponse.notFound();
    }
    const [origEvent] = events;
    const event = structuredClone(origEvent);

    ctx.logger.verbose("Patching the requested event.", { eventMUUID });
    try {
      // @ts-expect-error TS2345
      applyPatch<IGroupEvent>(event, operations, true, true, true);
    } catch (err) {
      // @ts-expect-error TS18046
      return ApiResponse.invalidRequest(err.message);
    }

    const protectedFields = ["ID", "creatorUserID", "createdDateTime", "updatedDateTime"];
    for (const prop of protectedFields) {
      if (event?.[prop] !== origEvent?.[prop]) {
        return ApiResponse.invalidRequest(`Cannot modify ${prop}`);
      }
    }

    // non creators non-FMs can only add users who has access and cannot modify other properties
    if (event?.creatorUserID !== ctx.user.ID && !ctx.callerHasAdminAccess()) {
      if (!origEvent?.public && !origEvent?.sharedWithUsers?.includes(ctx.user.ID)) {
        return ApiResponse.notFound();
      }
      if (origEvent?.public) {
        return ApiResponse.forbidden();
      }
      const protectedFieldsForNonCreator = [
        "name",
        "type",
        "startDateTime",
        "endDateTime",
        "public",
      ];
      for (const prop of protectedFieldsForNonCreator) {
        if (event?.[prop] !== origEvent?.[prop]) {
          return ApiResponse.forbidden(`User has no permissions to modify ${prop}`);
        }
      }
    }

    // @ts-expect-error TS2345
    const updatedEvent = await mongo.upsertGroupEvent(event);

    return ApiResponse.ok(updatedEvent);
  }
}
