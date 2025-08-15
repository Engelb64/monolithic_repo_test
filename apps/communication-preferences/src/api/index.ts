import { type Api, type IContext, type IDependencies } from "@core/common";
import { getEventStore, type IDBEventItem } from "@core/dynamodb";
import { ApiResponse, LambdaApi } from "@core/service";

import packageJSON from "../../package.json";
import { apiBaseURI } from "../config";
import CommunicationPreferencesProjector from "../projector/CommunicationPreferencesProjector";

export class API extends LambdaApi {
  constructor(dependencies?: IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", apiBaseURI, getAllCommunicationPreferences);
    this.on("GET", `${apiBaseURI}/{userID}`, getCommunicationPreferencesByUserId);
    this.on("POST", apiBaseURI, postCommunicationPreferences);
    this.on("PUT", `${apiBaseURI}/{userID}`, putCommunicationPreferences);
    this.on("DELETE", `${apiBaseURI}/{userID}`, deleteCommunicationPreferences);
  }
}

async function getAllCommunicationPreferences(request: Api.IRequest, ctx: IContext) {
  // Getting communication preferences of organization
  const array = await getCommunicationPreferencesByOrgId(ctx.user.orgID, ctx);
  // Limit for collection
  const limit = Number.parseInt(request.queryParams?.limit ?? "") || 25;
  // @ts-expect-error this needs to be looked at
  return ApiResponse.pagedCollection(request.requestURI, array, limit, ctx);
}

async function getCommunicationPreferencesByUserId(request: Api.IRequest, ctx: IContext) {
  // Getting user id from path params
  const userId = request.pathParams?.userID;
  // Getting communication preferences of organization
  const array = await getCommunicationPreferencesByOrgId(ctx.user.orgID, ctx);
  // Finding item that is relative to our user and is not deleted
  const item = array.find((e) => e.userID === userId && !e.isDeleted);

  // Check that item is exist
  if (!item) {
    throw ApiResponse.notFound();
  }

  return ApiResponse.ok(item);
}

async function postCommunicationPreferences(request: Api.IRequest, ctx: IContext) {
  // Getting data to save from body
  const { userID: userId, emails, pushNotifications } = request.requestBody;
  // Check that all parameters are inside the body
  if (!emails || !pushNotifications || !userId) {
    throw ApiResponse.parameterRequired("emails, pushNotifications, userID");
  }
  // Getting communication preferences of current organization
  const array = await getCommunicationPreferencesByOrgId(ctx.user.orgID, ctx);

  // Check that data is not exist
  if (array.some((e) => e.userID === userId && !e.isDeleted)) {
    throw ApiResponse.invalidRequest("The specified user Communication Preferences exists");
  }
  // Stop now if the request is a dry-run
  if (request.dryRun) {
    return ApiResponse.dryRunSuccessful();
  }
  // TODO: Update ctx uri to generic base
  // @ts-expect-error this needs to be looked at
  ctx.config.uris.base = ctx.config.uris.baseV2.slice(0, -5);
  // @ts-expect-error this needs to be looked at
  const uri = `${ctx.config.uris.base}${apiBaseURI}/${userId}`;

  // Data to save
  const data = {
    userID: userId,
    orgID: ctx.user.orgID,
    emails,
    pushNotifications,
    isDeleted: false,
  };

  const eventStore = getEventStore(ctx);

  // Creating event
  const event: IDBEventItem = eventStore.createEvent("UPSERT", ctx.user.orgID, data);

  // Saving event to db
  await eventStore.writeEvent(event, ctx);

  // Return successful response
  return ApiResponse.ok({ uri, userID: userId });
}

async function putCommunicationPreferences(request: Api.IRequest, ctx: IContext) {
  // Getting user id from path params
  const userId = request.pathParams?.userID;
  // Getting data to save from body
  const { emails, pushNotifications } = request.requestBody;
  // Check that all parameters are inside the body
  if (!emails || !pushNotifications) {
    throw ApiResponse.parameterRequired("emails, pushNotifications");
  }

  // Getting communication preferences of current organization
  const array = await getCommunicationPreferencesByOrgId(ctx.user.orgID, ctx);

  // Check that data is exist
  if (!array.some((e) => e.userID === userId && !e.isDeleted)) {
    throw ApiResponse.notFound();
  }
  // Stop now if the request is a dry-run
  if (request.dryRun) {
    return ApiResponse.dryRunSuccessful();
  }

  // Data to save
  const data = {
    userID: userId,
    orgID: ctx.user.orgID,
    emails,
    pushNotifications,
    isDeleted: false,
  };

  const eventStore = getEventStore(ctx);

  // Creating event
  const event: IDBEventItem = eventStore.createEvent("UPSERT", ctx.user.orgID, data);

  // Saving event to db
  await eventStore.writeEvent(event, ctx);

  // Return successful response
  return ApiResponse.noContent();
}

async function deleteCommunicationPreferences(request: Api.IRequest, ctx: IContext) {
  // Getting user id from path params
  const userId = request.pathParams?.userID;
  // Getting communication preferences of current organization
  const array = await getCommunicationPreferencesByOrgId(ctx.user.orgID, ctx);

  // Check that data is exist
  if (!array.some((e) => e.userID === userId && !e.isDeleted)) {
    throw ApiResponse.notFound();
  }
  // Stop now if the request is a dry-run
  if (request.dryRun) {
    return ApiResponse.dryRunSuccessful();
  }

  // Data to save
  const data = {
    userID: userId,
    isDeleted: true,
  };

  const eventStore = getEventStore(ctx);

  // Creating event
  const event: IDBEventItem = eventStore.createEvent("DELETE", ctx.user.orgID, data);

  // Saving event to db
  await eventStore.writeEvent(event, ctx);

  // Return successful response
  return ApiResponse.noContent();
}

async function getCommunicationPreferencesByOrgId(orgId: string, ctx: IContext) {
  // Getting events by organization id from db
  const events: IDBEventItem[] = await getEventStore(ctx).getEvents(orgId, ctx);

  // Projecting events
  const projector = new CommunicationPreferencesProjector(ctx);
  const projection = await projector.project({}, events);

  // Getting only values from our [key: value] dictionary
  return Object.values(projection);
}
