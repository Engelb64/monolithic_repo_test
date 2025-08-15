import { applyPatch, type Operation } from "fast-json-patch";
import _ from "lodash";

import { Users, type ITrip } from "@core/center-sdk";
import {
  ApiResponse,
  RoleCode,
  Time,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
} from "@core/common";
import { fromMongoUUID, toMongoUUID, type MongoUUID } from "@core/mongo";
import { Validators } from "@core/service";

import { Expenses } from "./Expenses";
import { MongoTrip, type IFindTripsParams, type ISearchTripsParams } from "./MongoTrip";
import { extractUsersByTravelArranger } from "./Utils";

export class Trips {
  static async createTrip(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose("Creating a new trip.");

    const body = request.requestBody;

    ctx.logger.verbose("Validating request...", request);
    const errors = Validators.SchemaValidator.validate(body, ctx.params?.OpenAPI.definitions);
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }
    if (body.ID) {
      return ApiResponse.invalidRequest("New trips cannot have an ID.");
    }
    if (body.isAutoCreated) {
      return ApiResponse.invalidRequest("New trips cannot specify a isAutoCreated.");
    }
    if (body.orgID) {
      return ApiResponse.invalidRequest("New trips cannot specify an orgID.");
    }

    const mongo = new MongoTrip(ctx, ctx.user.orgID);
    body.isAutoCreated = false;

    const expenseDelegateOf = new Set(ctx.user.delegateOf?.map((item: any) => item.ID));
    const travelArrangerOfUsers = await extractUsersByTravelArranger(ctx, ctx.user);
    const travelArrangerOf = new Set<string>(travelArrangerOfUsers.map(({ ID }) => ID));

    const isTravelManager = ctx.callerHasAdminAccess() || ctx.user.hasRole(RoleCode.TM);
    const expenseDelegateOfSpender = expenseDelegateOf.has(body.userID);
    const travelArrangerOfSpender = travelArrangerOf.has(body.userID);
    const mismatchedSpender = body.userID && body.userID !== ctx.user.ID;
    // check user permissions before adding in userID to body
    if (!body.userID) {
      body.userID = ctx.user.ID;
    } else if (
      mismatchedSpender &&
      !expenseDelegateOfSpender &&
      !travelArrangerOfSpender &&
      !isTravelManager
    ) {
      return ApiResponse.invalidRequest(
        "User not authorized to create a trip with specified userID.",
      );
    }

    // This might throw a "failed validation" error, but that's technically
    // a problem with us not handling things properly in the code, so we
    // don't want to report it as an invalid request
    try {
      const trip = await mongo.createTrip(body);
      return ApiResponse.ok(trip);
    } catch (err) {
      ctx.logger.error("Trip wasn't created", err);
      // @ts-expect-error TS2345
      return ApiResponse.invalidRequest(err);
    }
  }

  static async getTrips(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    // If search is true only the query params userid and name will be used the rest will be ignored
    const { queryParams } = request;
    const isSearch = Utils.asBool(queryParams?.search ?? "false");
    const timeRange = {
      startDateTime: queryParams?.startdate,
      endDateTime: queryParams?.enddate,
    };
    if (isSearch) {
      if (queryParams?.startdate || queryParams?.enddate || queryParams?.groupeventid) {
        return ApiResponse.invalidRequest(
          'Trip search only takes in the "userid" and "name" params.',
        );
      }
      return Trips.searchTrips(request, ctx);
    }

    for (const date of Object.keys(timeRange)) {
      if (timeRange[date]) {
        // eslint-disable-next-line no-useless-escape
        const isValidDate = new RegExp(/^\d{4}\-(0?[1-9]|1[012])\-(0?[1-9]|[12][0-9]|3[01])$/).test(
          timeRange[date],
        );
        if (!isValidDate) {
          const field = date === "startDateTime" ? "startdate" : "enddate";
          return ApiResponse.invalidRequest(`${field} should be in format YYYY-MM-DD.`);
        }
      }
    }

    ctx.logger.verbose("Finding the requested trips.", { queryParams });

    const query: IFindTripsParams = {};
    const expenseDelegateOf = new Set(ctx.user.delegateOf?.map((item: any) => item.ID));
    const travelArrangerOfUsers = await extractUsersByTravelArranger(ctx, ctx.user);
    const travelArrangerOf = new Set<string>(travelArrangerOfUsers.map(({ ID }) => ID));

    if (queryParams?.userid) {
      const userFromQueryParams = await Users.getByID_private(queryParams.userid, ctx);

      if (
        queryParams.userid !== ctx.user.ID &&
        !ctx.callerHasAdminAccess() &&
        !ctx.user.hasRole(RoleCode.EA) &&
        !expenseDelegateOf.has(queryParams.userid) &&
        !ctx.user.hasRole(RoleCode.travelArranger) &&
        !travelArrangerOf.has(queryParams.userid) &&
        !ctx.user.hasRole(RoleCode.TM) &&
        !userFromQueryParams?.roles?.includes(RoleCode.guestTraveler)
      ) {
        return ApiResponse.notFound();
      }
      query.userID = queryParams.userid;
    } else {
      // Default to "find all my trips"
      query.userID = ctx.user.ID;
    }

    if (timeRange.startDateTime) {
      query.startDateTime = Time.parseDate(queryParams?.startdate)?.startOf("day").toJSDate();
    }
    if (timeRange.endDateTime) {
      query.endDateTime = Time.parseDate(queryParams?.enddate)?.endOf("day").toJSDate();
    }
    if (query.endDateTime && query.startDateTime && query.endDateTime <= query.startDateTime) {
      return ApiResponse.invalidRequest("startdate must be before enddate.");
    }

    if (queryParams?.groupeventid) {
      query.groupEventID = queryParams.groupeventid;
    }
    if (queryParams?.sort) {
      query.sort = queryParams.sort;
    }

    const mongo = new MongoTrip(ctx, ctx.user.orgID);
    const trips = await mongo.findTrips(query);

    const isWithExpenses = Utils.asBool(queryParams?.withExpenses);
    if (isWithExpenses) {
      if (!trips.length) {
        return ApiResponse.ok(trips);
      }
      const withExpenses = await Expenses.getTripsRelatedExpenses(ctx, trips);
      return ApiResponse.ok(withExpenses);
    }

    return ApiResponse.ok(trips);
  }

  static async getTripByID(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const tripID = request.pathParams?.tripID;
    if (!tripID) {
      throw ApiResponse.parameterRequired("tripID");
    }
    ctx.logger.verbose("Getting the requested trip.", { tripID });

    const mongo = new MongoTrip(ctx, ctx.user.orgID);
    const trip = await mongo.getTripByID(tripID);

    const withExpenses = Utils.asBool(request.queryParams?.withExpenses);
    if (withExpenses) {
      if (!trip?.ID) {
        return ApiResponse.ok(trip);
      }
      const tripWithExpenses = await Expenses.getTripsRelatedExpenses(ctx, [trip]);
      return ApiResponse.ok(tripWithExpenses[0]);
    }

    return ApiResponse.ok(trip);
  }

  static async patchTrip(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const tripID = request.pathParams?.tripID;
    if (!tripID) {
      throw ApiResponse.parameterRequired("tripID");
    }

    let tripMUUID: MongoUUID;
    try {
      tripMUUID = toMongoUUID(tripID);
    } catch {
      return ApiResponse.invalidRequest("tripID is not a valid UUID");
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

    const mongo = new MongoTrip(ctx, ctx.user.orgID);

    // Build a query to find the trip by its id, but also enforce ownership so only
    // travelers/creators will be able to edit a particular trip.
    const query: IFindTripsParams = {
      ID: tripMUUID,
      userID: ctx.user.ID,
    };

    if (
      ctx.user.hasRole(RoleCode.CR) ||
      ctx.user.delegateOf ||
      ctx.user.hasRole(RoleCode.TM) ||
      ctx.user.hasRole(RoleCode.travelArranger)
    ) {
      delete query.userID;
    }

    const trips = await mongo.findTrips(query);
    if (trips.length != 1) {
      return ApiResponse.notFound();
    }

    // if user id of trip doesn't match user, check if its the spenders delegate, spenders travel arranger, TM role, or CR role
    if (trips[0]?.userID !== ctx.user.ID) {
      const expenseDelegateOf = new Set(ctx.user.delegateOf?.map((item: any) => item.ID));
      const travelArrangerOfUsers = await extractUsersByTravelArranger(ctx, ctx.user);
      const travelArrangerOf = new Set<string>(travelArrangerOfUsers.map(({ ID }) => ID));

      if (
        !ctx.user.hasRole(RoleCode.CR) &&
        !ctx.user.hasRole(RoleCode.TM) &&
        !expenseDelegateOf.has(trips[0]?.userID) &&
        // @ts-expect-error TS2532
        !travelArrangerOf.has(trips[0]?.userID)
      ) {
        return ApiResponse.notFound();
      }
    }
    const [origTrip] = trips;
    const trip = structuredClone(origTrip);

    ctx.logger.verbose("Patching the requested trip.", { tripID });
    try {
      // @ts-expect-error TS2345
      applyPatch<ITrip>(trip, operations, true, true, true);
    } catch (err) {
      // @ts-expect-error TS18046
      return ApiResponse.invalidRequest(err.message);
    }

    // There must be a better way to enforce this!
    const protectedFields = ["ID", "isAutoCreated", "userID", "createdDateTime", "updatedDateTime"];
    for (const prop of protectedFields) {
      if (trip?.[prop] !== origTrip?.[prop]) {
        return ApiResponse.invalidRequest(`Cannot modify ${prop}`);
      }
    }

    // TODO: Find a way to convert the patch into an update query so we can be more efficient (https://github.com/mongodb-js/jsonpatch-to-mongodb ?)
    // @ts-expect-error TS2345
    const updatedTrip = await mongo.upsertTrip(trip);

    return ApiResponse.ok(updatedTrip);
  }

  static async searchTrips(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { queryParams } = request;
    ctx.logger.verbose("Searching trips", { queryParams });

    const expenseDelegateOf = new Set(ctx.user.delegateOf?.map((item: any) => item.ID));
    const travelArrangerOfUsers = await extractUsersByTravelArranger(ctx, ctx.user);
    const travelArrangerOf = new Set<string>(travelArrangerOfUsers.map(({ ID }) => ID));

    const query: ISearchTripsParams = { userID: ctx.user.ID };
    // by default show 5 trips
    let limit = 5;

    const isTravelManager = ctx.callerHasAdminAccess() || ctx.user.hasRole(RoleCode.TM);

    if (queryParams?.userid) {
      if (
        queryParams.userid !== ctx.user.ID &&
        !isTravelManager &&
        !ctx.user.hasRole(RoleCode.EA) &&
        !expenseDelegateOf.has(queryParams.userid) &&
        !ctx.user.hasRole(RoleCode.travelArranger) &&
        !travelArrangerOf.has(queryParams.userid)
      ) {
        return ApiResponse.notFound();
      }
      query.userID = queryParams.userid;
    } else {
      query.userID = ctx.user.ID;
    }

    if (queryParams?.name) {
      query.name = queryParams.name;
      // update to show more results if searching by name
      limit = 10;
    }

    try {
      const mongo = new MongoTrip(ctx, ctx.user.orgID);
      const trips = await mongo.searchTrips({ query, index: "tripSearch", searchLimit: limit });
      const formattedTrips = Trips.formatTrips(trips);
      return ApiResponse.ok(formattedTrips);
    } catch (err) {
      ctx.logger.error("Error searching trips", { error: err });
      throw err;
    }
  }

  static formatTrips(trips): [ITrip] {
    return trips.map((trip) => {
      const formattedTrip = {
        ...trip,
        ID: fromMongoUUID(trip._id.ID),
        orgID: fromMongoUUID(trip._id.ID),
      };
      // delete properties added by mongodb search projection
      return _.omit(formattedTrip, ["score", "_id"]);
    });
  }
}
