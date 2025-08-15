/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import type { SQSRecord } from "aws-lambda";
import { applyPatch, type Operation } from "fast-json-patch";
import _ from "lodash";

import {
  Airlines,
  Airports,
  AllowedBookingTypeKeys,
  BookingDataSource,
  BookingType,
  CarRentalClassMapper,
  CostCenters,
  getMatchType,
  Merchants,
  Oauth,
  Organizations,
  SpotnanaTravelPreferencesTypes,
  TMCName,
  TravelDataUtils,
  Users,
  type IAirline,
  type IAirport,
  type IBooking,
  type IBookingSourceID,
  type IOrganization,
  type ISpotnanaTravelPreferences,
  type IUserFilter,
} from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  FeatureTogglesV2,
  RoleCode,
  Time,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IUser,
  type IUserEventData,
  type Lambda,
  type Types,
} from "@core/common";
import { Trace } from "@core/logger";
import { toDate } from "@core/mongo";
import { LambdaApi, Validators } from "@core/service";
import type { SQSClient } from "@core/sqs";
import {
  BaseTMC,
  TravelerGender,
  type AirlinePref,
  type IdentityDocument,
  type LoyaltyProgramsOption,
  type SpotnanaTMC,
  type User as TMCUser,
  type TravelPreferences,
} from "@core/tmcs";

import packageJSON from "../package.json";
import { allowedTypeOverridesForUnknown, Booking } from "./Booking";
import { BookingMatcher } from "./BookingMatcher";
import { BookingProjector } from "./BookingProjector";
import {
  BookingSource,
  BookingSourceEventType,
  UserBookingSource,
  type IBookingSourceEvent,
} from "./bookingSource";
import {
  alliances,
  cabins,
  fareTypes,
  flightTypes,
  mealPrefs,
  positions,
  seatAmenityTypes,
} from "./consts";
import { CostCenterEventStore } from "./EventStore";
import { Expenses } from "./Expenses";
import { GroupEvent } from "./GroupEvent";
import { MANAGED_BOOKING_SOURCES, MongoBooking, type IFindBookingsParams } from "./MongoBooking";
import { MongoBookingSource, type IBookingSourceEventsToAdd } from "./MongoBookingSource";
import Policies, { PoliciesHandlingError } from "./Policies";
import { TMCCostCenters, type TMCCostCenter } from "./TMCCostCenters";
import { TMCLastSync } from "./TMCLastSync";
import { TMCOrganizations } from "./TMCOrganizations";
import { TMCReceipt } from "./TMCReceipt";
import { TMCRematchBooking } from "./TMCRematchBooking";
import { TMCTraveler } from "./TMCTraveler";
import { TMCTravelPolicies } from "./TMCTravelPolicies";
import { TMCTrips } from "./TMCTrips";
import { TMCUsers } from "./TMCUsers";
import { TravelTask } from "./TravelTask";
import { Trips } from "./Trips";
import {
  TravelPolicyOperations,
  type TMCOrgTripSyncSQSMsg,
  type TMCSpotnanaTripDetailsSyncSQSMsg,
} from "./Types";
import { extractUsersByTravelArranger } from "./Utils";

const ORG_ID_WAS_NOT_PROVIDED = "orgid was not provided";

export class API extends LambdaApi {
  // @ts-expect-error TS2564
  public forceCallbackWaitsForEmptyEventLoopToFalse: boolean;

  constructor(dependencies: Types.IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS
    this.on("GET", "/v3.0/ping", API.checkSignsForLife.bind(API));

    // bookings
    this.on("GET", "/v3.0/bookings", API.getBookings.bind(API));
    this.on("GET", "/v3.0/bookings/{bookingID}", API.getBookingByID.bind(API));
    this.on("GET", "/v3.0/bookings/{bookingID}/matches", API.getBookingsBestMatch.bind(API));
    this.on("GET", "/v3.0/bookings/{bookingID}/receipt/private", API.getReceiptPrivate.bind(API));
    this.on("POST", "/v3.0/bookings", API.createBooking.bind(API));
    this.on("PATCH", "/v3.0/bookings/{bookingID}", API.patchBooking.bind(API));
    this.on(
      "DELETE",
      "/v3.0/bookings/{bookingID}/sourceIDs/{sourceName}",
      API.detachBookingSource.bind(API),
    );

    // trips
    this.on("GET", "/v3.0/trips", Trips.getTrips.bind(Trips));
    this.on("POST", "/v3.0/trips", Trips.createTrip.bind(API));
    this.on("GET", "/v3.0/trips/{tripID}", Trips.getTripByID.bind(Trips));
    this.on("PATCH", "/v3.0/trips/{tripID}", Trips.patchTrip.bind(Trips));

    // group events
    this.on("POST", "/v3.0/groupEvents", GroupEvent.createGroupEvent.bind(GroupEvent));
    this.on("GET", "/v3.0/groupEvents", GroupEvent.getGroupEvents.bind(GroupEvent));
    this.on("GET", "/v3.0/groupEvents/{eventID}", GroupEvent.getGroupEventByID.bind(GroupEvent));
    this.on("PATCH", "/v3.0/groupEvents/{eventID}", GroupEvent.patchGroupEvent.bind(GroupEvent));

    // traveler
    this.on("GET", "/v3.0/traveler", API.getTravelerMe.bind(API)); //deprecated, change to traveler/me
    this.on("GET", "/v3.0/traveler/me", API.getTravelerMe.bind(API));
    this.on("GET", "/v3.0/traveler/{userID}", API.getTravelerByID.bind(API));

    this.on("PUT", "/v3.0/traveler", API.updateTravelerMe.bind(API)); //deprecated change to traveler/me
    this.on("PUT", "/v3.0/traveler/me", API.updateTravelerMe.bind(API));
    this.on("PUT", "/v3.0/traveler/{userID}", API.updateTravelerByID.bind(API));

    this.on("GET", "/v3.0/travelPreferences", API.getTravelPreferencesMe.bind(API)); //deprecated change to travelPreferences/me
    this.on("GET", "/v3.0/traveler/me/travelPreferences", API.getTravelPreferencesMe.bind(API));
    this.on(
      "GET",
      "/v3.0/traveler/{userID}/travelPreferences",
      API.getTravelPreferencesByID.bind(API),
    );

    this.on("PUT", "/v3.0/travelPreferences", API.updateTravelPreferencesMe.bind(API)); //deprecated
    this.on("PUT", "/v3.0/traveler/me/travelPreferences", API.updateTravelPreferencesMe.bind(API));
    this.on(
      "PUT",
      "/v3.0/traveler/{userID}/travelPreferences",
      API.updateTravelPreferencesByID.bind(API),
    );

    this.on("GET", "/v3.0/emailPreferences", API.getEmailPreferencesMe.bind(API)); //deprecated
    this.on("GET", "/v3.0/traveler/me/emailPreferences", API.getEmailPreferencesMe.bind(API));
    this.on(
      "GET",
      "/v3.0/traveler/{userID}/emailPreferences",
      API.getEmailPreferencesByID.bind(API),
    );

    this.on("PUT", "/v3.0/emailPreferences", API.updateEmailPreferencesMe.bind(API)); //deprecated
    this.on("PUT", "/v3.0/traveler/me/emailPreferences", API.updateEmailPreferencesMe.bind(API));
    this.on(
      "PUT",
      "/v3.0/traveler/{userID}/emailPreferences",
      API.updateEmailPreferencesByID.bind(API),
    );

    this.on("GET", "/v3.0/loyaltyPrograms", API.getLoyaltyProgramsMe.bind(API)); //deprecated
    this.on("GET", "/v3.0/traveler/me/loyaltyPrograms", API.getLoyaltyProgramsMe.bind(API));
    this.on("GET", "/v3.0/traveler/{userID}/loyaltyPrograms", API.getLoyaltyProgramsByID.bind(API));

    this.on("PUT", "/v3.0/loyaltyPrograms", API.updateLoyaltyProgramsMe.bind(API)); //deprecated
    this.on("PUT", "/v3.0/traveler/me/loyaltyPrograms", API.updateLoyaltyProgramsMe.bind(API));
    this.on(
      "PUT",
      "/v3.0/traveler/{userID}/loyaltyPrograms",
      API.updateLoyaltyProgramsByID.bind(API),
    );

    this.on("GET", "/v3.0/airLoyaltyProgramsList", API.getAirLoyaltyProgramsList.bind(API));
    this.on("GET", "/v3.0/hotelLoyaltyProgramsList", API.getHotelLoyaltyProgramsList.bind(API));
    this.on("GET", "/v3.0/carLoyaltyProgramsList", API.getCarLoyaltyProgramsList.bind(API));

    //last sync
    this.on(
      "POST",
      "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
      TMCLastSync.createLastSync.bind(TMCLastSync),
    );
    this.on("GET", "/v3.0/lastsync", TMCLastSync.getLastSyncs.bind(TMCLastSync));
    this.on(
      "GET",
      "/v3.0/lastsync/{orgID}/tmc/{tmcName}",
      TMCLastSync.getLastSync.bind(TMCLastSync),
    );
    this.on(
      "PATCH",
      "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
      TMCLastSync.patchLastSync.bind(TMCLastSync),
    );

    this.on("POST", "/v3.0/sync/org-trips/{tmcName}", API.syncOrgTrips.bind(API));
    this.on("POST", "/v3.0/sync/travel-policies/{tmcName}", API.syncOrgTravelPolicies.bind(API));
    this.on("PATCH", "/v3.0/travel-policies/{tmcName}", API.patchTravelPolicy.bind(API));
    this.on("POST", "/v3.0/sync/trips/{tmcName}", API.syncTrips.bind(API));
    this.on("GET", "/v3.0/airports", this.getAirports.bind(this));
    this.on("POST", "/v3.0/airports/search", API.searchAirports.bind(API));
    // GET /v3.0/carclasses - previously this endpoint was used on the web to get opts for the Car class field, now it is no longer used there.
    // It was decided to leave it in case it is needed in the future.
    this.on("GET", "/v3.0/carclasses", this.getCarClasses.bind(this));
    this.on("GET", "/v3.0/airlines", this.getAirlines.bind(this));
    this.on("GET", "/v3.0/policies", API.getOrganizationPolicies.bind(API));

    this.on(
      "GET",
      "/v3.0/spotnanaTravelPreferencesTypes",
      this.getSpotnanaTravelPreferencesTypes.bind(API),
    ); //deprecated
    this.on("GET", "/v3.0/travelPreferencesTypes", this.getTravelPreferencesTypes.bind(API));

    // maybe change to /v3.0/tmc/organization/{orgID}/users
    this.on("POST", "/v3.0/tmc/users", API.syncUsersToTMC.bind(API));
    this.on(
      "POST",
      "/v3.0/tmc/users/findCreate/private",
      API.usersToTMCFindOrCreatePrivate.bind(API),
    );

    this.on("POST", "/v3.0/tmc/users/private", API.usersToTMCPrivate.bind(API));
    // @ts-expect-error TS2345
    this.on("POST", "/v3.0/tmc/users/bulk/private", API.bulkUsersToTMCPrivate.bind(API));
    this.on("POST", "/v3.0/tmc/tokenExchange", API.getTMCTokenExchange.bind(API));
    this.on("POST", "/v3.0/tmc/costcenters/sync", API.syncCostCentersToTMC.bind(API));
    this.on("POST", "/v3.0/tmc/travelarranger/sync", API.syncTAorTMWithSpotnana.bind(API));
    this.on("GET", "/v3.0/tmc/users/{userID}", API.getUserBusinessInfo.bind(API));
    this.on("GET", "/v3.0/tmc/offices", API.getOffices.bind(API));
    this.on("GET", "/v3.0/tmc/organization/{orgID}", API.getTmcOrg.bind(API), { checkOrg: false });
  }

  async afterInvoke(ctx: IContext /* event: any, response: any, error: any */): Promise<void> {
    try {
      await BookingProjector.notifyEventStore(ctx);
    } catch {
      // Errors should already have been logged so we can just ignore this.
    }
  }

  getAirlines() {
    const airlines: IAirline[] = Airlines.getAll();
    if (_.isEmpty(airlines)) {
      return ApiResponse.notFound();
    }
    return ApiResponse.ok(airlines);
  }

  getCarClasses() {
    if (_.isEmpty(CarRentalClassMapper.matrixACRISS.category)) {
      return ApiResponse.notFound();
    }
    const carClasses = CarRentalClassMapper.getCarClassesList();
    return ApiResponse.ok(carClasses);
  }

  getAirports() {
    const airports: IAirport[] = Airports.getAll();
    if (_.isEmpty(airports)) {
      return ApiResponse.notFound();
    }
    return ApiResponse.ok(airports);
  }

  getSpotnanaTravelPreferencesTypes() {
    const spotnanaTravelPreferences: ISpotnanaTravelPreferences =
      SpotnanaTravelPreferencesTypes.getTravelPreferencesTypes();
    if (_.isEmpty(spotnanaTravelPreferences)) {
      return ApiResponse.notFound();
    }
    return ApiResponse.ok(spotnanaTravelPreferences);
  }

  getTravelPreferencesTypes(request: Api.IRequest) {
    const tmc = request.queryParams?.tmc;
    if (!tmc) {
      return Promise.resolve(ApiResponse.invalidRequest("TMC was not provided"));
    }

    let travelPreferences = {};

    switch (tmc as BookingDataSource) {
      case BookingDataSource.spotnana:
        travelPreferences = SpotnanaTravelPreferencesTypes.getTravelPreferencesTypes();
        if (_.isEmpty(travelPreferences)) {
          return Promise.resolve(ApiResponse.notFound());
        }
        break;
    }

    return Promise.resolve(ApiResponse.ok(travelPreferences));
  }

  static searchAirports(request: Api.IRequest, _ctx: IContext): Promise<IApiResponse> {
    const value = request?.requestBody?.value;
    if (!value || value?.length < 3) {
      return Promise.resolve(
        ApiResponse.invalidRequest("Search value does not exist or less then 3 chars"),
      );
    }
    const results = Airports.search(value);

    return Promise.resolve(ApiResponse.ok(results));
  }

  static async getTmcOrg(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = request.pathParams?.orgID;
    const tmc = request.queryParams?.tmc;
    if (!orgID) {
      return ApiResponse.invalidRequest("Organization ID was not provided");
    }
    if (!tmc) {
      return ApiResponse.invalidRequest("TMC was not provided");
    }

    const org: IOrganization = await Organizations.getOrganization(orgID, ctx).catch((err) => {
      ctx.logger.warn(`Error getting tmc org ${orgID}.`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.invalidRequest(`Error getting organization with ID = ${orgID}`, err);
    });

    if (!org?.partnerFields?.[tmc]?.orgID) {
      ctx.logger.warn("TMC orgID does not exist", { request: request.requestBody });
      return ApiResponse.invalidRequest("TMC orgID does not exist");
    }

    const response = await TMCOrganizations.getOrg(org, tmc, ctx);

    return ApiResponse.ok(response);
  }

  static async getTravelerMe(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    return await API.getTraveler(ctx, request, false);
  }

  static async getTravelerByID(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    return await API.getTraveler(ctx, request, true);
  }

  private static async getTraveler(
    ctx: IContext,
    request: Api.IRequest,
    isUserIDFromPath: boolean,
  ): Promise<IApiResponse> {
    const { tmcUserID, org, tmc } = await API.validateRequest(request, ctx, isUserIDFromPath);
    const response = {};
    _.set(response, tmc, {});
    try {
      const result = await TMCTraveler.get(tmcUserID, org, ctx);
      _.set(response, tmc, result);
      return ApiResponse.ok(response);
    } catch (err) {
      // @ts-expect-error TS2339
      if (err?.cause?.details?.response?.status >= 500) {
        return ApiResponse.serviceUnavailable(`${tmc} API is unavailable`);
      }
      return ApiResponse.invalidRequest(`Error getting tmc traveler by tmc = ${tmc}`);
    }
  }

  static async getTravelPreferencesMe(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    return await API.getTravelPreferences(ctx, request, false);
  }

  static async getTravelPreferencesByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return await API.getTravelPreferences(ctx, request, true);
  }

  private static async getTravelPreferences(
    ctx: IContext,
    request: Api.IRequest,
    isUserIDFromPath: boolean,
  ): Promise<IApiResponse> {
    const { tmcUserID, org, tmc } = await API.validateRequest(request, ctx, isUserIDFromPath);
    const response = {};
    _.set(response, tmc, {});
    const result = await TMCTraveler.getTravelPreferences(ctx, tmcUserID, org).catch((err) => {
      ctx.logger.error("Get tmcTraveler error", err);
    });
    if (_.isEmpty(result)) {
      return ApiResponse.invalidRequest(`Error getting tmc traveler by tmc = ${tmc}`);
    }
    _.set(response, tmc, result);
    return ApiResponse.ok(response);
  }

  static async getEmailPreferencesMe(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    return await API.getEmailPreferences(ctx, request, false);
  }

  static async getEmailPreferencesByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return await API.getEmailPreferences(ctx, request, true);
  }

  static async getEmailPreferences(
    ctx: IContext,
    request: Api.IRequest,
    isUserIDFromPath: boolean,
  ): Promise<IApiResponse> {
    const { tmcUserID, org, tmc } = await API.validateRequest(request, ctx, isUserIDFromPath);
    const preferences = await TMCTraveler.getEmailPreferences(ctx, tmcUserID, org);
    return ApiResponse.ok({ [tmc]: preferences });
  }

  static async updateEmailPreferencesMe(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return API.updateEmailPreferences(ctx, request, false);
  }

  static async updateEmailPreferencesByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return API.updateEmailPreferences(ctx, request, true);
  }

  static async updateEmailPreferences(
    ctx: IContext,
    request: Api.IRequest,
    isUserIDFromPath: boolean,
  ): Promise<IApiResponse> {
    const { tmcUserID, org, tmc } = await API.validateRequest(request, ctx, isUserIDFromPath);
    if (!tmcUserID || !tmc) {
      return ApiResponse.invalidRequest(
        "tmc and userID is required for updating email preferences",
      );
    }

    const body = request.requestBody;
    if (_.isEmpty(body)) {
      return ApiResponse.invalidRequest("invalid body");
    }
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.EmailPreferences,
    );
    if (errors.length > 0) {
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(`Param ${errors[0].stack}`);
    }
    await TMCTraveler.updateEmailPreferences({
      ctx,
      userID: tmcUserID,
      userOrg: org,
      body: body[tmc],
    });
    const preferences = await TMCTraveler.getEmailPreferences(ctx, tmcUserID, org);
    return ApiResponse.ok({ [tmc]: preferences });
  }

  static async getLoyaltyProgramsMe(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    return await API.getLoyaltyPrograms(ctx, request, false);
  }

  static async getLoyaltyProgramsByID(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    return await API.getLoyaltyPrograms(ctx, request, true);
  }

  static async getLoyaltyPrograms(
    ctx: IContext,
    request: Api.IRequest,
    isUserIDFromPath: boolean,
  ): Promise<IApiResponse> {
    const { tmcUserID, org, tmc } = await API.validateRequest(request, ctx, isUserIDFromPath);
    const userLoyaltyPrograms = await TMCTraveler.getLoyaltyPrograms(ctx, tmcUserID, org);
    return ApiResponse.ok({ [tmc]: userLoyaltyPrograms });
  }

  static async updateLoyaltyProgramsMe(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return API.updateLoyaltyPrograms(ctx, request, false);
  }

  static async updateLoyaltyProgramsByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return API.updateLoyaltyPrograms(ctx, request, true);
  }

  static async updateLoyaltyPrograms(
    ctx: IContext,
    request: Api.IRequest,
    isUserIDFromPath: boolean,
  ): Promise<IApiResponse> {
    const { tmcUserID, org, tmc } = await API.validateRequest(request, ctx, isUserIDFromPath);
    const body = request.requestBody;
    if (!body || !tmc || !Array.isArray(body[tmc])) {
      return ApiResponse.invalidRequest("invalid body");
    }
    if (!tmcUserID) {
      return ApiResponse.invalidRequest("TMC usedID is required for updating loyalty program");
    }
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.LoyaltyPrograms,
    );
    if (errors.length > 0) {
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(`Param ${errors[0].stack}`);
    }
    await TMCTraveler.updateLoyaltyPrograms({
      ctx,
      userID: tmcUserID,
      userOrg: org,
      body: body[tmc],
    });
    const loyaltyPrograms = await TMCTraveler.getLoyaltyPrograms(ctx, tmcUserID, org);
    return ApiResponse.ok({ [tmc]: loyaltyPrograms });
  }

  static async getAirLoyaltyProgramsList(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const tmc = request.queryParams?.tmc;
    const org = await API.validateTmcOrg(ctx, tmc);
    let loyaltyProgramList: LoyaltyProgramsOption[] = [];
    const tmcClient = BaseTMC.createTMCClient(ctx, tmc as TMCName, org);
    try {
      loyaltyProgramList = await tmcClient.getAirLoyaltyPrograms();
    } catch (err) {
      ctx.logger.error("Get hotel loyalty programs list error", err);
      throw new CIDError("Get hotel loyalty programs list error", { cause: err });
    }
    return ApiResponse.ok(loyaltyProgramList);
  }

  static async getHotelLoyaltyProgramsList(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const tmc = request.queryParams?.tmc;
    const org = await API.validateTmcOrg(ctx, tmc);
    let loyaltyProgramList: LoyaltyProgramsOption[] = [];
    const tmcClient = BaseTMC.createTMCClient(ctx, tmc as TMCName, org);
    try {
      loyaltyProgramList = await tmcClient.getHotelLoyaltyPrograms();
    } catch (err) {
      ctx.logger.error("Get hotel loyalty programs list error", err);
      throw new CIDError("Get hotel loyalty programs list error", { cause: err });
    }
    return ApiResponse.ok(loyaltyProgramList);
  }

  static async getCarLoyaltyProgramsList(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const tmc = request.queryParams?.tmc;
    await API.validateTmcOrg(ctx, tmc);
    const loyaltyProgramList = TravelDataUtils.getCarLoyaltyPrograms();
    return ApiResponse.ok(loyaltyProgramList);
  }

  private static async getOffices(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    try {
      const tmc = request.queryParams?.tmc;
      const org = await API.validateTmcOrg(ctx, tmc);
      const tmcClient = BaseTMC.createTMCClient(ctx, tmc as TMCName, org);
      const tmcOrgID = org.partnerFields?.[tmcClient.tmcName]?.orgID;

      const orgLegalEntityID = org.partnerFields?.[tmcClient.tmcName]?.legalEntityID;
      if (!tmcOrgID || !orgLegalEntityID) {
        return ApiResponse.invalidRequest("tmc userID is required for updating user");
      }

      const offices = await tmcClient.getLegalEntityOffices(tmcOrgID, orgLegalEntityID);

      return ApiResponse.ok(offices?.elements);
    } catch (err) {
      ctx.logger.error("Error on get organization offices: ", {
        error: CIDError.exposeErrorProperties(err),
      });
      return ApiResponse.serverError(err);
    }
  }

  static async updateTravelerMe(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    return API.updateTraveler(ctx, request, false);
  }

  static async updateTravelerByID(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    return API.updateTraveler(ctx, request, true);
  }

  private static async updateTraveler(
    ctx: IContext,
    request: Api.IRequest,
    isUserIDFromPath: boolean,
  ): Promise<IApiResponse> {
    const { tmcUserID, org, tmc } = await API.validateRequest(request, ctx, isUserIDFromPath);
    const response: any = {};
    _.set(response, tmc, {});

    ctx.logger.verbose("Validating request...");
    const errors = Validators.SchemaValidator.validate(
      request.requestBody,
      ctx.params?.OpenAPI.definitions.TmcTravelerRequest,
    );

    if (errors.length > 0) {
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(`Param ${errors[0].stack}`);
    }
    const updates = request.requestBody[tmc] as TMCUser;
    if (_.isEmpty(updates)) {
      return ApiResponse.invalidRequest("Error no data for update");
    }
    const travelerGenders: string[] = [TravelerGender.Male, TravelerGender.Female];
    if (updates.gender && !travelerGenders.includes(updates.gender)) {
      return ApiResponse.invalidRequest("Error gender was not correct");
    }

    const traveler = await TMCTraveler.get(tmcUserID, org, ctx).catch((err) => {
      ctx.logger.error("Get tmcTraveler error", err);
    });
    //Merge existing data with new
    const putObject = _.merge({}, traveler, updates);
    //Clear empty fields
    const keys = Object.keys(putObject);
    const tmcTraveler: TMCUser = {};
    for (const key of keys) {
      if (!_.isEmpty(putObject[key])) {
        tmcTraveler[key] = putObject[key];
      }
    }
    //Set country code and type for phone number
    const phoneNumber = tmcTraveler.emergencyContactInfo?.phoneNumber ?? {};
    if (!_.isEmpty(phoneNumber)) {
      if (_.isEmpty(phoneNumber["type"])) {
        _.set(phoneNumber, "type", "MOBILE");
      }
      if (_.isEmpty(phoneNumber["countryCode"]) && !_.isEmpty(phoneNumber["extension"])) {
        const countryCode = Number(phoneNumber["extension"]?.replace(/\D/g, ""));
        _.set(phoneNumber, "countryCode", countryCode);
      }
      if (_.isEmpty(phoneNumber["isoCountryCode"])) {
        _.set(phoneNumber, "isoCountryCode", "US");
      }
      _.set(tmcTraveler, "emergencyContactInfo.phoneNumber", phoneNumber);
    }
    //Update identityDocs for request
    _.set(response, tmc, structuredClone(tmcTraveler));
    const identityDocs = tmcTraveler.identityDocs ?? null;
    if (_.isEmpty(identityDocs)) {
      _.set(tmcTraveler, "identityDocs", []);
    } else {
      const docs: IdentityDocument[] = [];
      for (const key in identityDocs) {
        if (!_.isEmpty(identityDocs[key])) {
          const res = {};
          if (_.isPlainObject(identityDocs[key])) {
            const item = {};
            for (const itemKey in identityDocs[key]) {
              if (!_.isEmpty(identityDocs[key][itemKey])) {
                item[itemKey] = identityDocs[key][itemKey];
              }
            }
            identityDocs[key] = item;
          }
          _.set(res, key, identityDocs[key]);
          if (!_.isEmpty(res)) {
            docs.push(res);
          }
        }
      }
      _.set(tmcTraveler, "identityDocs", docs);
    }
    // @ts-expect-error TS2488
    _.set(response, `${tmc}.identityDocs`, Object.assign({}, ...tmcTraveler.identityDocs));

    if (
      response?.spotnana?.identityDocs?.passport?.expiryDate?.iso8601 <=
      response?.spotnana?.identityDocs?.passport?.issuedDate?.iso8601
    ) {
      return ApiResponse.invalidRequest("Expiry date should be more then issued date");
    }

    if (!tmcUserID) {
      return ApiResponse.invalidRequest("tmc userID is required for updating user");
    }

    try {
      await TMCTraveler.put({ userID: tmcUserID, userOrg: org, tmcTraveler, ctx });
      return ApiResponse.ok(response);
    } catch (err) {
      ctx.logger.error("Update traveler error", err);
      return ApiResponse.invalidRequest(
        `Update traveler error: ${
          // @ts-expect-error TS2339
          err?.message || err?.response?.data?.errorMessages?.[0]?.message
        }`,
      );
    }
  }

  static async updateTravelPreferencesMe(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return await API.updateTravelPreferences(ctx, request, false);
  }

  static async updateTravelPreferencesByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    return await API.updateTravelPreferences(ctx, request, true);
  }

  private static async updateTravelPreferences(
    ctx: IContext,
    request: Api.IRequest,
    isUserIDFromPath: boolean,
  ): Promise<IApiResponse> {
    const { tmcUserID, org, tmc } = await API.validateRequest(request, ctx, isUserIDFromPath);

    const response: any = {};
    _.set(response, tmc, {});

    const updates = request.requestBody?.[tmc]?.preferences?.airPref;

    if (!updates) {
      throw ApiResponse.invalidRequest("Error no data for update");
    }

    const airlinePrefs: AirlinePref[] = updates.airlinePrefs ?? [];
    if (airlinePrefs.length) {
      for (let i = 0; i < airlinePrefs.length; i++) {
        const travelFlightType: string = updates.airlinePrefs?.[i]?.flightType;
        if (!_.isEmpty(travelFlightType) && !flightTypes.has(travelFlightType)) {
          throw ApiResponse.invalidRequest("Error flight type was not correct");
        }
      }
    }

    const travelAlliances: string[] = updates.alliancePref?.alliances;
    if (
      !_.isEmpty(travelAlliances) &&
      !travelAlliances.every((ta) => {
        return alliances.has(ta);
      })
    ) {
      throw ApiResponse.invalidRequest("Error alliances were not correct");
    }

    const travelFareTypes: string[] = updates.farePref?.fareTypes;
    if (
      !_.isEmpty(travelFareTypes) &&
      !travelFareTypes.every((ft) => {
        return fareTypes.has(ft);
      })
    ) {
      throw ApiResponse.invalidRequest("Error fare types were not correct");
    }

    const travelMealPrefs: string[] = updates.mealPref?.inclMealPrefs;
    if (
      !_.isEmpty(travelMealPrefs) &&
      !travelMealPrefs.every((mp) => {
        return mealPrefs.has(mp);
      })
    ) {
      throw ApiResponse.invalidRequest("Error meal preferences were not correct");
    }

    const travelSeatAmenityTypes: string[] = updates.seatAmenityPref?.seatAmenityTypes;
    if (
      !_.isEmpty(travelSeatAmenityTypes) &&
      !travelSeatAmenityTypes.every((at) => {
        return seatAmenityTypes.has(at);
      })
    ) {
      throw ApiResponse.invalidRequest("Error seat amenity types were not correct");
    }

    const seatLocationPrefs: string[] = updates.seatLocationPrefs ?? [];
    if (seatLocationPrefs.length) {
      for (let i = 0; i < seatLocationPrefs.length; i++) {
        const travelCabins: string[] = updates.seatLocationPrefs?.[i]?.cabins;
        if (
          !_.isEmpty(travelCabins) &&
          !travelCabins.every((tc) => {
            return cabins.has(tc);
          })
        ) {
          throw ApiResponse.invalidRequest("Error cabins were not correct");
        }

        const travelPosition: string = updates.seatLocationPrefs?.position;
        if (!_.isEmpty(travelPosition) && !positions.has(travelPosition)) {
          throw ApiResponse.invalidRequest("Error position was not correct");
        }
      }
    }
    const travelPreferences = await TMCTraveler.getTravelPreferences(ctx, tmcUserID, org).catch(
      (err) => {
        ctx.logger.error("Get tmcTraveler error", err);
      },
    );
    if (!tmcUserID) {
      return ApiResponse.invalidRequest("tmc userID is required for updating travel preferences");
    }
    const keys = Object.keys(updates);
    const resultTravelPreferences: TravelPreferences = _.cloneDeep(
      travelPreferences,
    ) as TravelPreferences;
    for (const key of keys) {
      _.set(resultTravelPreferences, `preferences.airPref[${key}]`, updates[key]);
    }
    _.set(response, tmc, _.cloneDeep(resultTravelPreferences));
    try {
      await TMCTraveler.putTravelPreferences({
        ctx,
        userID: tmcUserID,
        userOrg: org,
        travelPreferences: resultTravelPreferences,
      });
      return ApiResponse.ok(response);
    } catch (err) {
      ctx.logger.error("Update travel preferences error", err);
      throw ApiResponse.invalidRequest(
        `Update travel preferences error: ${
          // @ts-expect-error TS2339
          err?.message || err?.response?.data?.errorMessages?.[0]?.message
        }`,
      );
    }
  }

  async onEventBridgeEvent(event: any, ctx: IContext): Promise<IApiResponse> {
    const { action } = event;
    switch (action) {
      case "TriggerOrgTravelPoliciesSync-Spotnana":
        return await this.onSpotnanaTravelPoliciesSync(ctx);
      case "TriggerOrgTripSync-Spotnana":
        return await this.onSpotnanaOrgTripSync(ctx);
      // TRAV-928
      case "TriggerBookingRematch-Spotnana":
        return await TMCRematchBooking.onSpotnanaBookingRematch(ctx);
      default:
        ctx.logger.warn(`The action ${action} is not supported.`, event);
        return ApiResponse.notImplemented();
    }
  }

  async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    // Process a few messages at a time as configured in BatchSize in the AWS::Lambda::EventSourceMapping resource
    ctx.logger.verbose("Processing the record:", record);
    const messageId = record.messageId ?? null;
    const msgBody = record.body ?? ({} as any);
    const body = typeof msgBody === "string" ? JSON.parse(msgBody) : msgBody;

    const eventSourceARN = record.eventSourceARN ?? null;
    const messageID = messageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;
    const wrappedEnvelopedBody = body.body ?? null;
    const envelopedBody: any = _.isString(wrappedEnvelopedBody)
      ? JSON.parse(wrappedEnvelopedBody)
      : wrappedEnvelopedBody;

    switch (true) {
      case eventSourceARN.includes("tmc-trips-org-sync-processor"):
        ctx.logger.verbose("Processing org trip sync", { body: envelopedBody });
        return await TMCTrips.processOrgTripSync(ctx, envelopedBody);
      case eventSourceARN.includes("tmc-trips-details-sync-processor"):
        ctx.logger.verbose("Processing trip details sync", { body: envelopedBody });
        return await API.processTripDetailsSync(ctx, envelopedBody);
      case eventSourceARN.includes("tmc-travel-policies-org-sync-processor"):
        ctx.logger.verbose("Processing travel policies sync", { body: envelopedBody });
        return await TMCTravelPolicies.processTravelPoliciesSync(ctx, envelopedBody);
      case eventSourceARN.includes("travel-tasks"):
        ctx.logger.verbose("Processing travel task", { body: envelopedBody });
        return await TravelTask.processSQSMessage(ctx, envelopedBody);
      case eventSourceARN.includes("tmc-receipt"):
        ctx.logger.verbose("Processing TMC receipt", { body: envelopedBody });
        return await TMCReceipt.processReceiptSync(ctx, envelopedBody?.data);
      default:
        ctx.logger.error("Unknown queue source", { record });
    }
    // This doesn't actually trigger anything useful, but it doesn't hurt to
    // be semantically correct.
    return ApiResponse.notFound();
  }

  static async syncTrips(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(body, ctx.params?.OpenAPI.definitions);
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }
    const tmcName = request.pathParams?.tmcName as TMCName;
    const tripIDs = body.tripIDs ?? [];

    const resp: { fail: string[]; success: string[] } = {
      success: [],
      fail: [],
    };
    for (const tripID of tripIDs) {
      try {
        await TMCTrips.getAndProcessTripDirectlyFromTMC(ctx, tmcName, tripID);
        resp.success.push(tripID);
      } catch (err) {
        // Check for an upstream error code. We don't need to notify DRI if there was a timeout from spotnana.
        const maybeCode =
          (err as CIDError)?.details?.error?.code || (err as CIDError)?.cause?.details?.error?.code;
        if (maybeCode == "ETIMEDOUT") {
          ctx.logger.warn(`Timeout getting trip details for: ${tripID}`, { error: err });
        } else {
          ctx.logger.error(`Error in getting trip details for: ${tripID}`, { error: err });
        }
        // We probably don't need to enqueue the error, since this is expected that there
        // might be some errors when we try different tripIDs
        resp.fail.push(tripID);
      }
    }

    return ApiResponse.ok(resp);
  }

  static async syncOrgTrips(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(body, ctx.params?.OpenAPI.definitions);
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }
    const tmcName = request.pathParams?.tmcName as TMCName;
    const lastSyncDateTime = body?.lastSyncDateTime ?? null;
    const org = body?.org ?? null;
    const orgID = body?.orgID ?? null;
    try {
      const orgTripSQSMsg: TMCOrgTripSyncSQSMsg = {
        orgID,
        tmcName,
        lastSyncDateTime,
        org,
      };
      ctx.logger.verbose(`Adding ${tmcName} partner org to trip queue:`, orgTripSQSMsg);
      await ctx.params?.TMCOrgTripSyncClient.send(orgTripSQSMsg, orgID);
      return ApiResponse.noContent();
    } catch (err) {
      Trace.exception(err, { extra: { [tmcName]: orgID } });
      ctx.logger.error(`Can't trigger org sync from ${tmcName} for ${orgID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      ctx.logger.verbose("Org sync failure for org:", org);
      return ApiResponse.serverError(err);
    }
  }

  static async syncOrgTravelPolicies(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(body, ctx.params?.OpenAPI.definitions);
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }
    const tmcName = request.pathParams?.tmcName as TMCName;
    const org = body?.org ?? null;
    let orgID = body?.orgID ?? null;

    if (ctx.user.hasRole(RoleCode.TM)) {
      ({ orgID } = ctx.user);
    }

    try {
      const orgTravelPoliciesSQSMsg = {
        orgID,
        tmcName,
        org,
      };
      ctx.logger.info(
        `Adding ${tmcName} partner org to travel policies queue:`,
        orgTravelPoliciesSQSMsg,
      );
      await ctx.params?.TMCOrgTravelPoliciesSyncClient.send(orgTravelPoliciesSQSMsg, orgID);
      return ApiResponse.noContent();
    } catch (err) {
      Trace.exception(err, { extra: { [tmcName]: orgID } });
      ctx.logger.error(`Can't trigger travel policies sync from ${tmcName} for ${orgID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      ctx.logger.verbose("Travel policies sync failure for org:", org);
      return ApiResponse.serverError(err);
    }
  }

  static async patchTravelPolicy(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(body, ctx.params?.OpenAPI.definitions);
    if (errors.length !== 0) {
      // Since we only return one partial error to the caller, let's make sure the full details go into the log.
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }
    const tmcName = request.pathParams?.tmcName as TMCName;
    if (!tmcName) {
      return ApiResponse.invalidRequest("Tmc name is invalid");
    }

    if (!body.policyID) {
      return ApiResponse.invalidRequest("Policy id is invalid");
    }

    if (
      !body.operation ||
      ![
        TravelPolicyOperations.Add,
        TravelPolicyOperations.Update,
        TravelPolicyOperations.Remove,
      ].includes(body.operation)
    ) {
      return ApiResponse.invalidRequest("Patch operation is invalid");
    }

    switch (tmcName) {
      case TMCName.spotnana:
        return await TMCTravelPolicies.patchTravelPolicies({
          ctx,
          orgID: ctx.user.orgID,
          policyID: body.policyID,
          operation: body.operation,
        });
      default:
        return ApiResponse.invalidRequest("Tmc name is invalid");
    }
  }

  static async processTripDetailsSync(
    ctx: IContext,
    body: TMCSpotnanaTripDetailsSyncSQSMsg,
  ): Promise<IApiResponse> {
    ctx.logger.verbose("Matching the record:", { body });
    // Make sure we set the context orgID so everything works
    ctx.user.orgID = body.orgID;

    if (!_.isEmpty(body.pnrInfo)) {
      let response: IApiResponse = ApiResponse.noContent(); // Default to no-content
      // Let's try to split this up by traveler, just in case this is a synthetic PNR that
      // didn't go through the usual queue process.
      const pnrByTraveler = TMCTrips.splitPnrByTraveler(ctx, body.pnrInfo);
      for (const pnr of pnrByTraveler) {
        const updatedPnr = { ...body, pnrInfo: pnr };
        response = await BookingMatcher.matchSpotnanaBooking(ctx, updatedPnr);
      }
      // We should only ever have a single traveler-PNR outside of testing, so it should
      // be safe to just return the last response we got (or noContent if none).
      return response;
    }
    return ApiResponse.notImplemented();
  }

  static checkSignsForLife() {
    return ApiResponse.ok({
      message: "pong",
    });
  }

  // eslint-disable-next-line max-params
  protected async onEventBusEvent(
    entityType: string,
    eventType: string,
    data: any,
    orgID: string,
    ctx: IContext,
  ): Promise<void> {
    if (data.orgID && (ctx.user?.orgID != data.orgID || orgID != data.orgID)) {
      ctx.logger.error("expense eventbus event with mismatched orgID", {
        ctxOrgID: ctx.user?.orgID,
        orgID,
        data,
      });
      return;
    }
    switch (entityType) {
      case "organization": {
        switch (eventType) {
          case "upsert": {
            if (data?.partnerFields) {
              let shouldTryMatchingUsers = false;
              const tmcName = TMCOrganizations.getTMCNameFromOrg(data);
              const orgData = _.cloneDeep(data);
              if (tmcName) {
                if (data.partnerFields[tmcName]?.spotnanaData?.action === "create") {
                  const isSpotnanaDefaultApproverEnabled =
                    await ctx.params?.featureFlags?.getFlagValue(
                      {
                        organization: { key: orgID },
                        user: { key: ctx.user.ID },
                      },
                      "release-spotnana-default-approver",
                    );
                  const orgCreateData = await TMCOrganizations.createOrg(
                    data,
                    !!isSpotnanaDefaultApproverEnabled,
                    ctx,
                  );
                  shouldTryMatchingUsers = orgCreateData?.shouldTryMatchingUsers ?? false;
                  if (!_.isEmpty(orgCreateData?.tmcOrgId)) {
                    _.set(orgData, `partnerFields.${tmcName}.orgID`, orgCreateData?.tmcOrgId);
                  }
                } else if (data.partnerFields[tmcName]?.spotnanaData?.action === "update") {
                  await TMCOrganizations.updateTmcOrg(data, ctx);
                }
              }

              if (data.changes?.includes("partnerFields")) {
                // Enable TMC toggles
                await TMCOrganizations.toggleTmcToggles(ctx, data?.ID, true);
                // Sync costCenters on process org create
                const tmcCostCenters = await TMCCostCenters.orgCostCentersSync(data, ctx);
                //Sync users on process org create
                await TMCUsers.processBulkUserCreate({
                  orgData,
                  shouldTryMatchingUsers,
                  ctx,
                  tmcCostCenters,
                });
              } else if (data.changes && !data.changes.includes("partnerFields")) {
                ctx.logger.verbose(
                  "No partner fields change detected, skipping TMC user sync",
                  data,
                );
              }
              return;
            }
          }
        }
        break;
      }
      case "expense": {
        ctx.logger.info(`Received expense-${eventType} message`, { expenseID: data.ID, eventType });
        let response: IApiResponse | undefined;
        switch (eventType) {
          case "level2datamatched":
            response = await Expenses.onLevel2DataEvent(data, ctx);
            break;
          case "delete":
            response = await Expenses.onExpenseDeletedEvent(ctx, data.ID);
            break;
          case "batch":
            response = await Expenses.onExpenseBatchEvent(ctx, data);
            break;
          // fall through...
          case "adjustAmount": // also used for some reversal cases
          case "create":
          case "settle":
          case "update":
            response = await Expenses.onExpenseEvent(ctx, eventType, data);
            break;
        }
        if (response?.statusCode === ApiResponse.notImplemented().statusCode) {
          // Don't do anything. Mostly just don't throw an error.
          ctx.logger.verbose(`Not Implemented: ${eventType}`);
        } else if (response?.statusCode != ApiResponse.noContent().statusCode) {
          // The responses should only ever be noContent. If a different response is returned, the code needs to be changed.
          const errStr = `Unexpected ${response?.statusCode} response from expense:${eventType} handler`;
          const errDetails = { response };
          Trace.exception(new Error(errStr), { level: "warning", extra: errDetails });
          ctx.logger.warn(errStr, errDetails);
        }
        return;
      }

      case "rule": {
        const isSpotnanaDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
          {
            organization: { key: orgID },
            user: { key: ctx.user.ID },
          },
          "release-spotnana-default-approver",
        );

        if (
          !isSpotnanaDefaultApproverEnabled ||
          data?.type !== "expenses.approval.setApprover.default"
        ) {
          return;
        }

        try {
          const organization: IOrganization = await Organizations.getOrganization(orgID, ctx).catch(
            (err) => {
              ctx.logger.warn(`Error retrieving organization ${orgID}. Skipping TMC user sync.`, {
                error: CIDError.exposeErrorProperties(err),
              });
              throw ApiResponse.noContent();
            },
          );

          if (!organization?.partnerFields?.spotnana?.orgID) {
            return;
          }

          const conditions = data?.evaluation?.conditions || [];
          const actions = data?.evaluation?.actions || [];

          const user = conditions.find((el) => el?.property === "userID");
          const approverAction = actions.find((el) => el?.approver?.ID);

          if (user?.value) {
            const userChanges = {
              ID: user.value,
              changes: ["syncDefaultApproverId"],
              syncDefaultApproverId: approverAction?.approver?.ID || null,
            };

            await TMCUsers.processUserUpdate(userChanges, organization, ctx);
          }
        } catch (error) {
          ctx.logger.error("TMC default approver create/update error:", { error });

          if (ApiResponse.isUnexpectedError(error)) {
            if (data.isFromDLQ) {
              ctx.logger.info("Event already processed from DLQ");
              return;
            }

            try {
              await TMCUsers.sendToDLQ({ userData: data, orgID, eventType, entityType, ctx });
            } catch (dlqError) {
              const message = "TMC default approver create/update DLQ enqueue failed";
              Trace.research(message, "Spotnana default approver sync", {
                extra: { userID: data.ID, orgID, eventType },
              });
              ctx.logger.error(message, { error: dlqError });
            }
          }
        }

        return;
      }

      case "user": {
        try {
          const org: IOrganization = await Organizations.getOrganization(orgID, ctx).catch(
            (err) => {
              ctx.logger.warn(`Error getting org ${orgID}. Will skip TMC user sync for this org.`, {
                error: CIDError.exposeErrorProperties(err),
              });
              throw ApiResponse.noContent();
            },
          );

          if (org.partnerFields) {
            switch (eventType) {
              case "create":
                {
                  await TMCUsers.processUserCreate({ userData: data, userOrg: org, ctx });
                }
                break;

              case "update":
                {
                  // Will be finished in next story
                  await TMCUsers.processUserUpdate(data, org, ctx);
                }
                break;

              case "patch":
                {
                  // Not needed for now, only phone numbers updates are using it
                  // await Users.processUserPatch(data, ctx);
                }
                break;

              case "delete":
                {
                  await TMCUsers.processUserDelete(data, org, ctx);
                }
                break;
              default:
                break;
            }

            return;
          }
        } catch (e) {
          try {
            ctx.logger.error("TMC User create/update error:", { error: e });
            if (data.isFromDLQ) {
              ctx.logger.info("The event is coming from DLQ already");
            } else {
              await TMCUsers.sendToDLQ({ userData: data, orgID, eventType, entityType, ctx });
            }
          } catch (err) {
            Trace.exception(err, { extra: { userID: data.ID, orgID, eventType } });
            ctx.logger.error("TMC User create/update DLQ enqueue failed", { error: err });
          }
          return;
        }
        break;
      }
      case "tmc": {
        switch (eventType) {
          case "receipt":
            //TODO CV3-22395 temp support both scenario (sqs and sns for deployment process)
            await TMCReceipt.processReceiptSync(ctx, data).catch((err) => {
              const error = new CIDError("Attach TMC Receipt Error", {
                cause: err,
                details: {
                  orgID: data?.orgID,
                  expenseID: data?.expenseID,
                  bookingID: data?.ID,
                },
              });
              ctx.logger.error(String(error.message), { error });
              return ApiResponse.serverError(error);
            });
            break;
          case "policies":
            await Policies.checkPolicyViolation(data?.ID, ctx).catch((err) => {
              const error = new CIDError("Check Policy Violation error", {
                cause: err,
                details: {
                  orgID: data?.orgID,
                  expenseID: data?.expenseID,
                  bookingID: data?.ID,
                },
              });
              ctx.logger.error(String(error.message), { error });
              return ApiResponse.serverError(error);
            });
            break;
          default:
            break;
        }
        return;
      }
      case "costCenter": {
        const hasTMCCostCentersToggle = await FeatureTogglesV2.orgHasToggle(
          orgID,
          "tmc.costcenters.spotnana",
          ctx,
        );
        if (!hasTMCCostCentersToggle) {
          return;
        }

        const org: IOrganization = (await Organizations.getOrganization(orgID, ctx).catch((err) => {
          ctx.logger.warn(`Error getting org ${orgID}. Will skip TMC user sync for this org.`, err);
          return ApiResponse.noContent();
        })) as IOrganization;
        const tmcName = TMCOrganizations.getTMCNameFromOrg(org);
        if (org.partnerFields && tmcName) {
          const { ID, name, archived, parentCostCenterID } = data;
          const parentID = data.parentID || parentCostCenterID;

          if (!ID) {
            ctx.logger.error("Missing required event params", { ID });
            throw ApiResponse.invalidParameter("ID");
          }

          const costCenter = await CostCenters.getByID(ctx, ID);
          const costCenterId = costCenter?.integrationInfo?.spotnana?.externalID;

          if (archived === true && costCenterId) {
            await TMCCostCenters.deleteCC(ctx, org, costCenterId);
            const updates = {
              ID,
              orgID,
              integrationInfo: null,
            };
            await CostCenterEventStore.writeEvent({
              orgID,
              eventType: "updateintegrationinfo",
              updates,
              ctx,
            });
            return;
          }

          if (eventType === "create" || (!archived && !costCenterId)) {
            // get parentCC name by parentID
            const parentCC = parentID && (await CostCenters.getByID(ctx, parentID));
            // create name in format parentName|currentCCName|orgLegalEntityID
            const orgLegalEntityID = org.partnerFields.spotnana?.legalEntityID;
            // @ts-expect-error TS2345
            const tmcCCName = TMCCostCenters.getTMCCCName({ name }, parentCC, orgLegalEntityID);

            const tmcCCs = await TMCCostCenters.getAllCCs(ctx, org);
            const matchCC = tmcCCs.find(
              (tmcCC) => tmcCC.name?.toLowerCase() === tmcCCName?.toLowerCase(),
            );
            const newTmcCC =
              matchCC ||
              (await TMCCostCenters.createCC(ctx, org, {
                name: tmcCCName,
              }));

            if (newTmcCC) {
              const updates = {
                ID,
                orgID,
                integrationInfo: {
                  spotnana: {
                    externalID: newTmcCC.id,
                  },
                },
              };
              await CostCenterEventStore.writeEvent({
                orgID,
                eventType: "updateintegrationinfo",
                updates,
                ctx,
              });
            }
            return;
          }

          if (costCenterId && ((!archived && parentID && name) || eventType === "rename")) {
            const parentCC = parentID && (await CostCenters.getByID(ctx, parentID));
            const orgLegalEntityID = org.partnerFields.spotnana?.legalEntityID;
            // @ts-expect-error TS2345
            const tmcCCName = TMCCostCenters.getTMCCCName({ name }, parentCC, orgLegalEntityID);

            await TMCCostCenters.renameCC(ctx, org, {
              id: { id: costCenterId },
              name: tmcCCName,
            });
            return;
          }
        }
        break;
      }
      default:
        break;
    }

    ctx.logger.warn("Travel is not interested in this event", {
      orgID,
      entityType,
      eventType,
    });
  }

  async invokeEventBusEvent(event: any, ctx: IContext): Promise<void> {
    const redirectResponse = await Utils.redirectEvent(ctx, event);
    if (redirectResponse !== false) {
      return;
    }

    const sns = event.Records[0].Sns;
    const topic = sns.TopicArn?.split(":")[5];

    if (!topic.startsWith("eventbus-")) {
      // To support events on other SNS topics, services should override
      // invokeEventBusEvent with their own version. See `expenses`
      // service for an example.
      ctx.logger.error(`invokeEventBusEvent invoked via off-topic event: '${topic}'.`);
      // We could simply return (or even throw an exception) but that
      // might risk breaking existing code that handles compatible
      // messages. Instead, let's just keep an eye on the logs for awhile.
      // return;
    }

    // Parse the message from the payload. It should be a string but check it just
    // in case unit tests or another context have already decoded it for us.
    const message = _.isString(sns.Message) ? JSON.parse(sns.Message) : sns.Message;

    const { entityType, eventType, data } = message;

    if (_.startsWith(topic, "eventbus-costcenter-update-spenders")) {
      const org: IOrganization = await Organizations.getOrganization(message.orgID, ctx).catch(
        (err) => {
          ctx.logger.warn(`Error getting org ${orgID}. Will skip TMC user sync for this org.`, {
            error: CIDError.exposeErrorProperties(err),
          });
          throw ApiResponse.noContent();
        },
      );
      const { costCenterID, orgID, data: users } = message;
      const userData = {
        costCenterID,
        org,
        users,
      };
      await TMCUsers.processCostCenterUserChange(userData, ctx);
      return;
    }

    // Eventbus events are supposed arrive with the orgID as the event key.
    // If this is an inter-service call, make sure to also update the ctx user's orgID
    // for mongodb and other libs that look at this value.
    const orgID = message.key;
    if (!ctx.user?.orgID || ctx.user?.orgID === "synthetic") {
      ctx.user.orgID = orgID;
    } else {
      ctx.logger.warn("Received event bus notification with mismatched event and user orgID", {
        messageID: sns.MessageId,
        orgID,
        ctxOrgID: ctx.user.orgID,
      });
    }

    // messageID should have already been placed into ctx.requestID but
    // let's be explicit here in case something unexpected happened.
    ctx.logger.info(`Received event bus notification: ${entityType}-${eventType}`, {
      orgID,
      messageID: sns.MessageId,
    });

    // Activate any toggles for the org.
    if ("createUserToggles" in this) {
      await this.createUserToggles(orgID, ctx);
    }
    try {
      await this.onEventBusEvent(entityType, eventType, data, orgID, ctx);
      return;
    } catch (err) {
      if (ApiResponse.isUnexpectedError(err)) {
        ctx.logger.error("Unhandled onEventBusEvent error", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw err;
      }
      // Any "expected" ApiResponse value like notFound should now be safe to ignore.
    }
  }

  static async getBookingByID(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const bookingID = request.pathParams?.bookingID;
    if (!bookingID) throw ApiResponse.invalidParameter("bookingID");

    ctx.logger.verbose("Getting booking by ID");
    const mongo = new MongoBooking(ctx);
    try {
      const booking = await mongo.getBookingByID(bookingID);
      if (booking) {
        return ApiResponse.ok(booking);
      }
      return ApiResponse.notFound();
    } catch (err) {
      if (ApiResponse.isUnexpectedError(err)) {
        ctx.logger.error("Error getting booking by ID", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError(err);
      }
      throw err;
    }
  }

  static async patchBooking(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const bookingID = request.pathParams?.bookingID;
    if (!bookingID) throw ApiResponse.invalidParameter("bookingID");

    const withEvent = _.isEqual(request.queryParams?.withevent ?? "true", "true");
    const body = request.requestBody;
    if (!body || _.isEmpty(body)) {
      ctx.logger.error("PATCH contains no or empty body");
      return ApiResponse.invalidRequest("No body provided");
    }

    let triggerReceiptEvent = false;

    let operations: Operation[];
    if (Array.isArray(body)) {
      operations = body;
    } else if (_.isObjectLike(body)) {
      operations = [body];
    } else {
      ctx.logger.error("PATCH contains invalid body", { body });
      return ApiResponse.invalidRequest("Malformed PATCH body provided");
    }

    ctx.logger.info("Patching booking", { bookingID });
    const mongo = new MongoBooking(ctx);
    const mongoSource = new MongoBookingSource(ctx);

    try {
      let booking = await mongo.getBookingByID(bookingID);

      if (!booking) {
        return ApiResponse.notFound();
      }
      // (Re)project older bookings that might predate auto-projection (Remove this block some time after May 2023, as everything should be re-projected after that)
      // TODO (Re)project older bookings CV3-21720 for property "tmc.isLocked"
      if (
        !booking.allowedTypes ||
        (!booking[booking.type] && AllowedBookingTypeKeys.includes(booking.type as any)) ||
        (booking?.tmc?.hasTMC && !_.has(booking, "tmc.isLocked"))
      ) {
        await BookingProjector.project(booking, mongoSource);
      }
      if (!(await booking.canBeModifiedByCurrentUser(ctx))) {
        throw ApiResponse.forbidden("User does not have rights to modify this booking");
      }

      const onlyExpenseOperation = operations[0]?.path === "/expenseID" && operations.length === 1;
      // if changes only for booking entity - path === /{bookingType}/index/{fieldID}
      const changesForBookingEntity = operations.find(
        // @ts-expect-error TS2538
        (operation) => BookingType[operation.path?.split("/")?.[1]],
      );

      const skipUserSource = booking.isOOP !== true && onlyExpenseOperation;
      // Some of the validations make small updates of their own, so let's
      // wrap the whole thing in a transaction.
      await mongo.withTransaction(async () => {
        if (!booking) return ApiResponse.notFound();

        const sourceEvents: IBookingSourceEventsToAdd = [];

        // All modifications of a booking actually happen on the associated UserSource,
        // so make sure that we actually have one.
        let userSource: UserBookingSource | undefined;
        const userSourceID = booking?.getSource(BookingDataSource.user);
        if (!skipUserSource) {
          if (userSourceID?.sourceID?.ID) {
            userSource = BookingSource.asUserBookingSource(
              // @ts-expect-error TS2345
              await mongoSource.getBookingSourceByID(userSourceID.sourceID.ID),
            );
          } else {
            userSource = await API.getOrCreateUserSourceByExpenseID(booking, mongoSource);
            booking = await mongo.attachSource(booking, userSource, true);
            sourceEvents.push({
              sourceID: userSource.ID,
              event: BookingSource.constructEvent(BookingSourceEventType.create, {
                bookingID: booking.ID,
              }),
            });
          }
        }

        // Because operations actually happen on userSource, we need to keep track of which
        // root properties to copy into place after edits are performed.
        const propsToCopy = new Set<string>();

        /** Detaches and all non-User sources from the specified booking */
        const detachAndRemoveSources = async (
          isUserRequest: IBookingSourceEvent<BookingSourceEventType.detach>["values"]["isUserRequest"] = true,
          sourceNote?: string,
        ): Promise<void> => {
          const sourcesForDetach = booking?.sourceIDs.filter(
            ({ sourceName }) => sourceName !== BookingDataSource.user,
          );
          for (const source of sourcesForDetach || []) {
            [booking] = await mongo.detachSource(
              // @ts-expect-error TS2345
              booking,
              source.sourceID.ID,
              true,
              true,
              sourceNote,
              isUserRequest,
            );
          }
        };

        // Validate, and maybe do some prep-related modifications (that's why we're in a transaction)
        // Note: Use an old-school for-loop because we might be adding/modifying operations inside the loop.
        for (let idx = 0; idx < operations.length; idx++) {
          const operation = operations[idx];

          const pathSplit = operation?.path?.split("/") ?? [];
          const leadingSlash = pathSplit.shift();
          if (leadingSlash !== "" || !pathSplit[0]) {
            throw ApiResponse.invalidRequest(`Invalid json-patch path: ${operation?.path}`);
          }

          propsToCopy.add(pathSplit[0]);

          if (operation?.path === "/isOOP") {
            // no-op to prevent "invalid path" response at the end of this if-else chain
          } else if (operation?.path === "/isUnmanaged") {
            if (operation.op === "replace") {
              if (!_.isBoolean(operation.value)) {
                throw ApiResponse.invalidRequest("isUnmanaged must be a boolean");
              } else if (booking?.tmc?.hasTMC) {
                const source = booking.sourceIDs?.find(
                  (src) => src?.sourceName === booking?.tmc.tmcName,
                );
                if (!source) {
                  const errMessage = "TMC src is not attached to booking";
                  ctx.logger.error(errMessage, { bookingID: booking.ID, orgID: booking.orgID });
                  throw ApiResponse.invalidRequest(errMessage);
                }
                try {
                  // detach tmc src
                  [booking] = await mongo.detachSource(
                    booking,
                    source.sourceID.ID,
                    true,
                    true,
                    "isUnmanaged:true",
                    true,
                  );
                } catch (err) {
                  // @ts-expect-error TS2339
                  switch (err?.details?.reason) {
                    case "locked":
                      throw ApiResponse.invalidParameter(
                        `${source.sourceName} is locked to this expense.`,
                      );
                    case "onlyOneSource":
                      throw ApiResponse.invalidParameter(
                        `${source.sourceName} is the only source.`,
                      );
                  }
                  throw err;
                }
              } else {
                // This state is allowed
              }
            }
          } else if (operation?.path === "/expenseID") {
            // Note: expenseID is a special case. Regardless of the operation, the booking in question
            // will always end up attached to an expenseID unless there is an error.
            if (operation.op === "add" && operation.value) {
              triggerReceiptEvent = true;
              if (booking?.expenseID && booking?.expenseID !== operation.value) {
                throw ApiResponse.invalidRequest(
                  "This booking is already attached to a different expense",
                );
              }

              if (booking?.sourceIDs) {
                const sources = await mongoSource.getBookingSourcesBySourceIDs(booking.sourceIDs);
                for (const source of sources) {
                  // This should not happen, but let's check just in case.
                  if (source.expenseID && source.expenseID !== operation.value) {
                    const error = new CIDError("Booking with no expense has expense sources", {
                      details: {
                        bookingID: booking.ID,
                        sourceID: source.ID,
                        expenseID: source.expenseID,
                      },
                    });
                    ctx.logger.error(error.message, { error });
                    Trace.exception(error);
                    throw ApiResponse.invalidRequest(
                      "One of the booking sources is already locked to a different expense",
                    );
                  }
                }
              }
              const existingBookingOnExpense = await mongo.getBookingByExpenseID(operation.value);
              if (existingBookingOnExpense) {
                try {
                  const { booking: result, changed } = await mongo.mergeBookings({
                    into: existingBookingOnExpense,
                    // @ts-expect-error TS2345
                    from: booking,
                    takeSources: MANAGED_BOOKING_SOURCES,
                  });
                  booking = result;
                  if (!changed) {
                    return ApiResponse.ok(booking);
                  }
                } catch (e) {
                  if (e instanceof Error && e?.message?.includes("BAD MERGE")) {
                    // known merge error, so return as BAD REQUEST
                    return ApiResponse.invalidRequest(e.message);
                  }
                  throw e;
                }
              }
            } else if (operation.op === "remove") {
              if (booking?.expenseID) {
                const sources = await mongoSource.getBookingSourcesBySourceIDs(booking.sourceIDs);
                for (const source of sources) {
                  [booking] = await mongo.detachSource(
                    booking,
                    source.ID,
                    true,
                    true,
                    `removeExpenseID:${booking.expenseID}`,
                    true,
                  );
                }
                // We've actually detached any non-locked sources from the expenseID, but in the process we've
                // confirmed the expenseID on this specific Booking and its User source data. Make sure to
                // copy that into place.
                operations[idx] = {
                  path: "/expenseID",
                  op: "add",
                  value: booking.expenseID,
                };
              } else {
                // Setting this to null will make sure the patch doesn't try to remove a nonexistent expenseID
                // @ts-expect-error TS2322
                operations[idx] = null;
              }
            }
          } else if (operation?.path === "/type") {
            if (operation.op !== "replace") {
              const errMessage = 'Booking type only supports the "replace" operation';
              ctx.logger.warn(errMessage);
              throw ApiResponse.invalidRequest(errMessage);
            }

            // If we want change type manual for booking and this booking has attached sources, so we need to reset all sources before projection
            if (booking?.isOOP) {
              await detachAndRemoveSources(true, "isOOP:changeType");
            }

            if (userSource) {
              userSource[BookingDataSource.user] = {};
              if (booking?.type && userSource[booking.type]) {
                userSource[booking.type] = null;
              }
            }
            if (booking?.type && booking[booking.type]) {
              booking[booking.type] = null;
            }

            const newType = BookingType[operation.value];
            if (!newType) {
              throw ApiResponse.invalidRequest(`Unrecognized booking type: ${operation.value}`);
            }
            // Allow override of type if CR credentials
            const isUserCR = ctx.user.hasRole(RoleCode.CR);
            if (
              !booking?.allowedTypes.includes(operation.value) &&
              !isUserCR &&
              operation.value !== BookingType.unknown &&
              !booking?.isOOP
            ) {
              throw ApiResponse.invalidRequest(`This booking cannot be set to type: ${newType}`);
            }
            if (newType === BookingType.none) {
              // Any Booking is allowed to be set to "not a booking"
              if (booking?.tmc.hasTMC) {
                // we have a TMC source we need to try and detach first
                const tmcSource = booking.sourceIDs.find(
                  (src) => src.sourceName === booking?.tmc.tmcName,
                );
                try {
                  [booking] = await mongo.detachSource(
                    booking,
                    // @ts-expect-error TS18048
                    tmcSource.sourceID.ID,
                    true,
                    true,
                    "bookingType:none",
                    true,
                  );
                } catch (err) {
                  // @ts-expect-error TS2339
                  switch (err?.details?.reason) {
                    case "locked":
                      throw ApiResponse.invalidParameter(
                        `${tmcSource?.sourceName} is locked to this expense.`,
                      );
                    case "onlyOneSource":
                      throw ApiResponse.invalidParameter(
                        `${tmcSource?.sourceName} is the only source.`,
                      );
                  }
                  throw err;
                }
              }
            } else if (
              booking?.sourceIDs?.length == 1 &&
              booking.sourceIDs[0]?.sourceName == BookingDataSource.user
            ) {
              // If we only have user-data source, this is most likely an OOP expense+booking.
              // In which case, the user can set the type however they choose.
            } else if (booking?.allowedTypes.includes(operation.value)) {
              // The type can be set to the allowed types
            } else {
              // Look at the sources to determine the available type-change options
              // @ts-expect-error TS18047
              const sources = await mongoSource.getBookingSourcesBySourceIDs(booking.sourceIDs);
              const sourceTypes = new Set(sources.map((s) => s.type));
              if (sourceTypes.has(newType)) {
                // It's ok to set the type to anything matching an existing source (including "unknown")
              } else {
                if (!allowedTypeOverridesForUnknown.has(newType)) {
                  throw ApiResponse.invalidRequest(
                    `This booking cannot be set to type: ${newType}`,
                  );
                }
                // Check that there isn't a conflicting type already attached to the booking, too
                const disallowedTypeMatches = [...allowedTypeOverridesForUnknown].filter(
                  (t) => t !== newType && sourceTypes.has(t),
                );
                if (disallowedTypeMatches.length > 0 && !isUserCR) {
                  throw ApiResponse.invalidRequest(
                    `This booking cannot be set to type: ${newType}`,
                  );
                }
              }
            }
          } else if (pathSplit[0] === "transaction") {
            if (operation?.op === "add" || operation?.op === "replace") {
              if (booking?.isOOP && pathSplit[1] !== "mcc") {
                await detachAndRemoveSources(true, "isOOP:changeType");
              }

              // @ts-expect-error TS2454
              userSource[BookingDataSource.user] = {};
              if (booking?.[booking.type]) {
                booking[booking.type] = null;
              }
              switch (pathSplit[1]) {
                case "amount":
                  operation.value = Number(operation.value);
                  if (Number.isNaN(operation.value)) {
                    throw ApiResponse.invalidRequest("Amount is NaN");
                  }
                  break;
                case "merchantID":
                  {
                    const merchant = await Merchants.getMerchantByID(ctx, operation.value);
                    if (!merchant?.ID) {
                      throw ApiResponse.invalidRequest(`merchantID not found: ${operation.value}`);
                    }

                    let type = merchant.bookingType;
                    if (!type) {
                      type = Booking.getMerchantCategoryCodeBookingType(merchant.mcc);
                    }
                    operations.push({
                      op: booking?.type ? "replace" : "add",
                      path: "/type",
                      value: type,
                    });

                    // The merchant ID we got back might be a "merged" ID (or a test value), so
                    // make sure to update to the canonical ID.
                    operation.op = booking?.transaction?.merchantID ? "replace" : "add";
                    operation.value = merchant.ID;

                    if (merchant.name) {
                      operations.push({
                        op: booking?.transaction?.merchantName ? "replace" : "add",
                        path: "/transaction/merchantName",
                        value: merchant.name,
                      });
                    }
                    if (merchant.mcc) {
                      operations.push({
                        op: booking?.transaction?.mcc ? "replace" : "add",
                        path: "/transaction/mcc",
                        value: merchant.mcc,
                      });
                    }
                    if (merchant.airfare?.[0]?.IATA) {
                      operations.push({
                        op: booking?.airfare?.[0]?.issuingCarrier ? "replace" : "add",
                        path: "/airfare/0/issuingCarrier",
                        value: merchant.airfare?.[0]?.IATA,
                      });
                      // Ensure this has a value or the check inside of `pathSplit.length >= 2` below will throw a 400.
                      // @ts-expect-error TS18047
                      booking.airfare = booking.airfare ?? [];
                      // @ts-expect-error TS18047
                      booking.airfare[0] = booking.airfare[0] ?? {};
                    }
                  }
                  break;

                case "mcc":
                  {
                    const type = Booking.getMerchantCategoryCodeBookingType(operation.value);
                    operations.push({
                      op: booking?.type ? "replace" : "add",
                      path: "/type",
                      value: type,
                    });
                  }
                  break;
                default:
                  break;
              }
            }
          } else if (pathSplit.length >= 2) {
            pathSplit.pop(); // need to create correct path

            const bookingTypeKey = BookingType[pathSplit[0]];
            if (
              !bookingTypeKey ||
              !booking?.[bookingTypeKey] ||
              !AllowedBookingTypeKeys.includes(bookingTypeKey as any)
            ) {
              throw ApiResponse.invalidRequest(`Invalid json-patch path: ${operation?.path}`);
            }

            // @ts-expect-error TS2322
            if (!_.has(booking, [pathSplit[0], pathSplit[1]])) {
              ctx.logger.info(`This booking has no ${pathSplit[0]} by index ${pathSplit[1]}`);
              applyPatch<IBooking>(
                booking,
                [
                  {
                    op: "add",
                    path: `/${pathSplit[0]}`,
                    value: [{}],
                  },
                ],
                true,
                true,
                true,
              );
            }
            //if path.length > 2 means nested obj or array with obj
            if (pathSplit.length > 2 && !_.has(booking, pathSplit)) {
              let path;
              let value;
              const isIndex = !Number.isNaN(pathSplit.at(-1) as any); // how isNaN ever not true for a string?
              const pathClone = _.clone(pathSplit);
              pathClone.pop();

              if (isIndex && !_.has(booking, pathClone)) {
                path = `/${pathClone.join("/")}`;
                value = [{}];
              } else {
                path = `/${pathSplit.join("/")}`;
                value = {};
              }

              applyPatch<IBooking>(
                booking,
                [
                  {
                    op: "add",
                    path,
                    value,
                  },
                ],
                true,
                true,
                true,
              );
            }
          } else {
            throw ApiResponse.invalidRequest(`Invalid json-patch path: ${operation?.path}`);
          }

          if (operation?.op === "add") {
            const airportOperations: { op: string; path: string; value: string }[] = [];
            if (operation.path.endsWith("originAirportCode")) {
              const { countryName, name } = TravelDataUtils.getAirportByCode(operation.value);

              airportOperations.push(
                {
                  op: "add",
                  path: operation.path.replace("originAirportCode", "originAirportCountry"),
                  value: countryName,
                },
                {
                  op: "add",
                  path: operation.path.replace("originAirportCode", "originAirportName"),
                  value: name,
                },
              );
            } else if (operation.path.endsWith("destinationAirportCode")) {
              const { countryName, name } = TravelDataUtils.getAirportByCode(operation.value);

              airportOperations.push(
                {
                  op: "add",
                  path: operation.path.replace(
                    "destinationAirportCode",
                    "destinationAirportCountry",
                  ),
                  value: countryName,
                },
                {
                  op: "add",
                  path: operation.path.replace("destinationAirportCode", "destinationAirportName"),
                  value: name,
                },
              );
            }
            if (!_.isEmpty(airportOperations)) {
              // @ts-expect-error TS2345
              applyPatch<IBooking>(booking, airportOperations, true, true, true);
            }
          }
        }

        try {
          // @ts-expect-error TS2345
          applyPatch<IBooking>(booking, operations, true, true, true);
        } catch (error) {
          ctx.logger.verbose("ApplyPatch booking error", { error });
          throw error;
        }

        // We should already have an expenseID associated with the UserBookingSource, but make sure just in case it
        // somehow wasn't already applied through other operations.
        if (!skipUserSource) {
          propsToCopy.add("expenseID");

          for (const key of propsToCopy) {
            // @ts-expect-error TS2454
            if (userSource[key]) {
              // @ts-expect-error TS2454
              userSource[key] = booking[key];
            } else {
              // @ts-expect-error TS2454
              userSource[BookingDataSource.user][key] = booking[key];
            }
          }
          // @ts-expect-error TS2454
          await mongoSource.upsertBookingSource(userSource);
        }

        // Now that we've added/updated the source, let's project the booking and save it again
        booking = await BookingProjector.projectAndSave({
          ctx,
          // @ts-expect-error TS2345
          booking,
          eventType: "updated",
          mongo,
          mongoSource,
          forceNotify: true,
          withEvent,
          sourceEvents,
        });
      });

      let matchedBooking = booking;
      if (!(booking.isOOP === false) && !booking.isUnmanaged && !changesForBookingEntity) {
        ctx.logger.info("matchAndSave after user edit", { operations });
        matchedBooking = await BookingMatcher.matchAndSave({ ctx, booking, mongo, mongoSource });
      } else {
        ctx.logger.info("skipping matchAndSave after user edit", { operations });
      }
      // Create tmc.receipt event
      const hasReceiptToggle = await FeatureTogglesV2.orgHasToggle(
        booking?.orgID,
        "tmc.receipt.spotnana",
        ctx,
      );
      if (
        hasReceiptToggle &&
        booking?.expenseID &&
        _.isEqual(booking?.tmc?.tmcName, TMCName.spotnana) &&
        triggerReceiptEvent
      ) {
        ctx.logger.verbose("Attach receipt event for manualMatch tmc booking", {
          bookingID: matchedBooking?.ID,
          expenseID: matchedBooking?.expenseID,
        });
        await TMCReceipt.triggerReceiptDownload(matchedBooking, matchedBooking?.orgID, ctx);
      }
      return ApiResponse.ok(matchedBooking);
    } catch (err) {
      if (ApiResponse.isUnexpectedError(err)) {
        ctx.logger.error("Error patching booking source", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError(err);
      }
      throw err;
    }
  }

  static async detachBookingSource(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const bookingID = request.pathParams?.bookingID;

    if (!bookingID) throw ApiResponse.invalidParameter("bookingID");

    const sourceName = request.pathParams?.sourceName as BookingDataSource;

    if (!sourceName) throw ApiResponse.invalidParameter("sourceName");

    const mongo = new MongoBooking(ctx);

    const originalBooking = await mongo.getBookingByID(bookingID);
    if (!originalBooking) {
      return ApiResponse.notFound();
    }

    if (!(await originalBooking.canBeModifiedByCurrentUser(ctx))) {
      throw ApiResponse.forbidden("User does not have rights to modify this booking");
    }

    try {
      let booking;
      await mongo.withTransaction(async () => {
        // Find the sourceID for the requested source name
        const sourceIDs: IBookingSourceID[] = originalBooking.sourceIDs || [];
        const source = sourceIDs.find((item) => item.sourceName === sourceName);
        if (!source) {
          throw ApiResponse.notFound(`No ${sourceName} source`);
        }

        try {
          [booking] = await mongo.detachSource(
            originalBooking,
            source.sourceID.ID,
            true,
            true,
            "deleteSourceViaApi",
            true,
          );
        } catch (err) {
          // @ts-expect-error TS2339
          switch (err?.details?.reason) {
            case "locked":
              throw ApiResponse.invalidParameter(`${source.sourceName} is locked to this expense.`);
            case "onlyOneSource":
              throw ApiResponse.invalidParameter(`${source.sourceName} is the only source.`);
          }
          throw err;
        }
      });

      booking = await mongo.upsertBooking(booking);

      BookingProjector.queueBookingEvent({ ctx, booking, eventType: "updated" });

      return ApiResponse.ok(booking);
    } catch (err) {
      if (ApiResponse.isUnexpectedError(err)) {
        ctx.logger.error("Error detaching booking source", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError(err);
      }
      throw err;
    }
  }

  static async getBookingsBestMatch(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const tmcName = request.queryParams?.tmc ?? "";
    const bookingID = request.pathParams?.bookingID;
    if (!bookingID) throw ApiResponse.invalidParameter("bookingID");
    const mongo = new MongoBooking(ctx);

    const booking = await mongo.getBookingByID(bookingID);
    if (!booking) {
      return ApiResponse.notFound();
    }

    if (!(await booking.canBeModifiedByCurrentUser(ctx))) {
      throw ApiResponse.forbidden("User does not have rights to modify this booking");
    }

    try {
      if (!booking.canMatchOtherBookings()) {
        return ApiResponse.ok({
          matches: [],
          matchType: "none",
        });
      }

      const matcher = new BookingMatcher(ctx, mongo, undefined);
      const { matches, confidence } = await matcher.findMatches({
        booking,
        tmcName,
        matchLogNote: "userRequest",
        allowReverseMatch: false,
      });

      return ApiResponse.ok({
        matches,
        matchType: getMatchType(confidence),
      });
    } catch (err) {
      if (ApiResponse.isUnexpectedError(err)) {
        ctx.logger.error("Error getting booking matches", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError(err);
      }
      throw err;
    }
  }

  static async getBookings(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    // Travel Manager (also CR and FM) can view all bookings for the requested org
    const isTravelManager = ctx.callerHasAdminAccess() || ctx.user.hasRole(RoleCode.TM);

    const { queryParams } = request;
    ctx.logger.verbose("Getting the requested bookings.", queryParams);

    let expenseID = queryParams?.expenseid;
    const withExpense = expenseID?.toLowerCase() === "any";
    const withoutExpense = expenseID?.toLowerCase() === "none";
    if (withExpense || withoutExpense) {
      expenseID = undefined;
    }
    const typeName = queryParams?.type;
    // @ts-expect-error TS2345
    const type = Utils.getEnumByValue(BookingType, typeName);
    if (!!typeName && !type) {
      throw ApiResponse.invalidParameter("type");
    }
    let spenderUserID = queryParams?.spenderid;
    // If not CR/FM/TM (which can access an entire org), then the spender should default to the current user.
    if (!spenderUserID && !isTravelManager) {
      spenderUserID = ctx.user.ID;
    }
    const travelerUserID = queryParams?.travelerid;
    const tmcName = queryParams?.tmc;

    const airline = queryParams?.airline;
    const startDate = toDate(queryParams?.startdate);
    const endDate = toDate(queryParams?.enddate);

    const offset = queryParams?.offset ?? null;
    const limit = queryParams?.limit ?? 50;

    let mismatchedSpender = spenderUserID && spenderUserID != ctx.user.ID;
    let mismatchedTraveler = travelerUserID && travelerUserID != ctx.user.ID;

    if (mismatchedSpender || mismatchedTraveler) {
      if (isTravelManager) {
        mismatchedSpender = false;
        mismatchedTraveler = false;
      } else if (
        ctx.user.hasRole(RoleCode.travelArranger) ||
        ctx.user.hasRole(RoleCode.expenseDelegate) ||
        ctx.user.hasRole(RoleCode.EA)
      ) {
        const expenseDelegateOf = new Set(ctx.user.delegateOf?.map((item: any) => item.ID));
        const travelArrangerOfUsers = await extractUsersByTravelArranger(ctx, ctx.user);
        const travelArrangerOf = new Set<string>(travelArrangerOfUsers.map(({ ID }) => ID));
        if (
          mismatchedSpender &&
          ((spenderUserID && travelArrangerOf.has(spenderUserID)) ||
            expenseDelegateOf.has(spenderUserID) ||
            ctx.user.hasRole(RoleCode.EA))
        ) {
          mismatchedSpender = false;
        }
        if (
          mismatchedTraveler &&
          ((travelerUserID && travelArrangerOf.has(travelerUserID)) ||
            expenseDelegateOf.has(travelerUserID) ||
            ctx.user.hasRole(RoleCode.EA))
        ) {
          mismatchedTraveler = false;
        }
      }

      if (mismatchedSpender) {
        throw ApiResponse.forbidden("User does not have access to spenderUserID");
      }
      if (mismatchedTraveler) {
        throw ApiResponse.forbidden("User does not have access to travelerUserID");
      }
    }
    const managedOnly = queryParams?.managedonly;
    const isUnmanaged = managedOnly ? !Utils.asBool(managedOnly) : undefined;
    if (managedOnly && !_.isBoolean(isUnmanaged)) {
      throw ApiResponse.invalidParameter("managedonly");
    }
    const isOOP = queryParams?.isoop ? Utils.asBool(queryParams?.isoop) : undefined;
    if (isOOP && !_.isBoolean(isOOP)) {
      throw ApiResponse.invalidParameter("isoop");
    }
    const filter: IFindBookingsParams = {
      expenseID,
      withExpense,
      withoutExpense,
      type: type ?? undefined,
      spenderUserID,
      travelerUserID,
      tmcName,
      airfare: { airline },
      tmc: {
        tripID: queryParams?.tmctripid,
        bookingID: queryParams?.tmcbookingid,
      },
      startDate: startDate ?? undefined,
      endDate: endDate ?? undefined,
      isUnmanaged,
      isOOP,
      limit,
      offset: offset ?? undefined,
    };

    if (_.isEmpty(filter)) {
      throw ApiResponse.invalidParameter(`Invalid params received: ${JSON.stringify(queryParams)}`);
    }

    const mongo = new MongoBooking(ctx);
    try {
      const response = await mongo.findBookingsWithPagination(filter);
      return ApiResponse.ok(response);
    } catch (err) {
      // Wrap the error so Sentry can still trace it
      throw ApiResponse.serverError(err);
    }
  }

  async onSpotnanaTravelPoliciesSync(ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose(
      "Responding to TriggerOrgTravelPoliciesSync-Spotnana event for all orgs with Spotnana as TMC",
    );

    try {
      const orgs = await TMCOrganizations.getOrgsByTmc(ctx, TMCName.spotnana);
      if (!orgs?.items.length) {
        ctx.logger.warn("No organizations found with Spotnana as TMC");
        return ApiResponse.ok(null);
      }

      const sqsClient: SQSClient = (ctx as any).params?.TMCOrgTravelPoliciesSyncClient;

      ctx.logger.verbose(`Orgs with Spotnana TMC: ${orgs?.items.length} found`);

      for (const [index, org] of orgs?.items?.entries() || []) {
        ctx.user.orgID = org.ID;
        const partialOrg = {
          ID: org.ID,
          partnerFields: org.partnerFields,
        } as IOrganization;
        try {
          ctx.logger.verbose(
            `Syncing Spotnana travel policies org to queue (${index + 1} of ${orgs.items.length}):`,
            org.ID,
          );
          await sqsClient.send({
            tmcName: TMCName.spotnana,
            externalOrgID: org.partnerFields?.spotnana?.orgID,
            org: partialOrg,
            orgID: org.ID,
          });
        } catch (err) {
          Trace.exception(err, {
            extra: { orgID: org.ID, externalOrgID: org.partnerFields?.spotnana?.orgID },
          });
          ctx.logger.error("Spotnana partner org travel policies enqueue failed", {
            error: CIDError.exposeErrorProperties(err),
          });
          return ApiResponse.serverError(err);
        }
      }
      return ApiResponse.noContent();
    } catch (err) {
      if (ApiResponse.isUnexpectedError(err)) {
        Trace.exception(err);
        ctx.logger.error("Error getting spotnana partner orgs", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError(err);
      }
      throw err;
    }
  }

  async onSpotnanaOrgTripSync(ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose("Responding to TriggerOrgTripSync event for all orgs with Spotnana as TMC");
    const request = Utils.getLambdaServiceRequest("organizations", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { tmc: "spotnana" };

    try {
      const orgs = await request.send();
      if (!orgs?.items.length) {
        ctx.logger.info("No organizations found with Spotnana as TMC");
        return ApiResponse.ok(null);
      }
      const sqsClient: SQSClient = (ctx as any).params?.TMCOrgTripSyncClient;

      ctx.logger.verbose(`Orgs with Spotnana TMC: ${orgs?.items.length} found`, {
        orgIDs: orgs?.items.map((org) => org.ID),
      });

      for (const [index, org] of orgs?.items?.entries() || []) {
        ctx.user.orgID = org.ID;
        const partialOrg = {
          ID: org.ID,
          partnerFields: org.partnerFields,
        } as IOrganization;
        try {
          ctx.logger.verbose(
            `Adding Spotnana partner org to queue (${index + 1} of ${orgs.items.length}):`,
            { orgID: org.ID },
          );
          await sqsClient.send({
            tmcName: TMCName.spotnana,
            externalOrgID: org.partnerFields.spotnana.orgID,
            org: partialOrg,
            orgID: org.ID,
          });
        } catch (err) {
          Trace.exception(err, {
            extra: { orgID: org.ID, externalOrgID: org.partnerFields.spotnana.orgID },
          });
          ctx.logger.error("Spotnana partner org enqueue failed", {
            error: CIDError.exposeErrorProperties(err),
          });
          return ApiResponse.serverError(err);
        }
      }
      return ApiResponse.noContent();
    } catch (err) {
      if (ApiResponse.isUnexpectedError(err)) {
        Trace.exception(err);
        ctx.logger.error("Error getting spotnana partner orgs", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError(err);
      }
      throw err;
    }
  }

  static async usersToTMCFindOrCreatePrivate(request: Api.IRequest, ctx: IContext) {
    let { org }: { org: IOrganization } = request.requestBody;
    const orgID = request.queryParams?.orgid ?? org?.ID;
    const skipEvent = Utils.asBool(request.queryParams?.skipevent ?? "false");
    if (!orgID) {
      return ApiResponse.invalidRequest("Organization ID was not provided");
    }
    if (!org?.partnerFields) {
      org = await Organizations.getOrganization(orgID, ctx);
    }
    const tmcName = TMCOrganizations.getTMCNameFromOrg(org);
    if (!org.partnerFields || !tmcName) {
      return ApiResponse.invalidRequest("TMC is not configured for this organization");
    }

    const isSpotnanaBulkDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID },
        user: { key: ctx.user.ID },
      },
      "release-spotnana-bulk-default-approver",
    );

    const response = {};
    const { users }: { users: IUserEventData[] } = request.requestBody;

    let orgUsers: IUser[] = [];
    if (users.length >= 10) {
      orgUsers = isSpotnanaBulkDefaultApproverEnabled
        ? await Users.getAllInOrgPrivate(ctx, {
            archived: false,
            timeout: 30000,
          })
        : [];
    }

    for (const user of users) {
      if (!user?.ID) {
        ctx.logger.verbose("user was undefined in usersToTMCFindOrCreatePrivate");
        continue;
      }

      try {
        const existingExternalID = user.integrationInfo?.[tmcName]?.externalID;

        if (existingExternalID) {
          ctx.logger.verbose(`user ${user.ID} already has an external ID: ${existingExternalID}`);
          continue;
        }

        const tempDefaultApproverID = user.defaultApprover?.ID;

        if (isSpotnanaBulkDefaultApproverEnabled && tempDefaultApproverID) {
          try {
            const defaultApproverUser =
              !orgUsers.length && user?.ID
                ? await Users.getByID_private(user.ID, ctx, orgID)
                : orgUsers.find((item) => item?.ID === tempDefaultApproverID);

            if (defaultApproverUser?.integrationInfo?.spotnana?.externalID) {
              user.tmcDefaultApproverId =
                defaultApproverUser?.integrationInfo?.spotnana?.externalID;
            }
          } catch (error) {
            ctx.logger.error(`Failed to get default approver info ${tempDefaultApproverID}`, {
              error,
            });
          }
        }

        const externalID = await TMCUsers.processUserFindOrCreate({
          userData: user,
          userOrg: org,
          ctx,
          skipEvent,
        });

        response[user.ID] = {
          integrationInfo: {
            [tmcName]: {
              externalID,
            },
          },
        };
      } catch (err) {
        ctx.logger.error("TMC User upsert error:", err);
      }
    }
    ctx.logger.verbose("TMC Users upsert complete", response);
    return ApiResponse.ok(response);
  }

  static async usersToTMCPrivate(request: Api.IRequest, ctx: IContext) {
    let { org }: { org: IOrganization } = request.requestBody;
    const orgID = request.queryParams?.orgid ?? org?.ID;
    const skipEvent = Utils.asBool(request.queryParams?.skipevent ?? "false");
    if (!orgID) {
      return ApiResponse.invalidRequest("Organization ID was not provided");
    }
    if (!org?.partnerFields) {
      org = await Organizations.getOrganization(orgID, ctx);
    }
    const tmcName = TMCOrganizations.getTMCNameFromOrg(org);
    if (!org.partnerFields || !tmcName) {
      return ApiResponse.invalidRequest("TMC is not configured for this organization");
    }

    const isSpotnanaBulkDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID },
        user: { key: ctx.user.ID },
      },
      "release-spotnana-bulk-default-approver",
    );

    const response = {};
    const { users }: { users: IUserEventData[] } = request.requestBody;

    let orgUsers: IUser[] = [];
    if (users.length >= 10) {
      orgUsers = isSpotnanaBulkDefaultApproverEnabled
        ? await Users.getAllInOrgPrivate(ctx, {
            archived: false,
            timeout: 30000,
          })
        : [];
    }

    for (const user of users) {
      try {
        const existingExternalID = user.integrationInfo?.[tmcName]?.externalID;

        if (existingExternalID) {
          ctx.logger.verbose(`user ${user.ID} already has an external ID: ${existingExternalID}`);
          continue;
        }

        const tempDefaultApproverID = user.defaultApprover?.ID;

        if (isSpotnanaBulkDefaultApproverEnabled && tempDefaultApproverID) {
          try {
            const defaultApproverUser =
              !orgUsers.length && user?.ID
                ? await Users.getByID_private(user.ID, ctx, orgID)
                : orgUsers.find((item) => item?.ID === tempDefaultApproverID);

            if (defaultApproverUser?.integrationInfo?.spotnana?.externalID) {
              user.tmcDefaultApproverId =
                defaultApproverUser?.integrationInfo?.spotnana?.externalID;
            }
          } catch (error) {
            ctx.logger.error(`Failed to get default approver info ${tempDefaultApproverID}`, {
              error,
            });
          }
        }

        const externalID = await TMCUsers.processUserCreate({
          userData: user,
          userOrg: org,
          ctx,
          skipEvent,
        });

        // @ts-expect-error TS2538
        response[user.ID] = {
          integrationInfo: {
            [tmcName]: {
              externalID,
            },
          },
        };
      } catch (err) {
        ctx.logger.error("TMC User create error:", err);
      }
    }
    ctx.logger.info("TMC Users create complete", response);
    return ApiResponse.ok(response);
  }

  static async bulkUsersToTMCPrivate(request: Api.IRequest, ctx: IContext) {
    try {
      const { users } = request.requestBody;
      const orgID = request.queryParams?.orgid;
      if (!orgID) return ApiResponse.parameterRequired("orgid");

      const org = await Organizations.getOrganization(orgID, ctx);

      const tmcName = TMCOrganizations.getTMCNameFromOrg(org);
      if (!org.partnerFields || !tmcName) {
        return ApiResponse.invalidRequest("TMC is not configured for this organization");
      }
      const response = await TMCUsers.processBulkUserUpdate({ orgID, users, org, ctx });
      ctx.logger.verbose("TMC Users update complete", response);
      return ApiResponse.ok(response);
    } catch (e) {
      ctx.logger.error("TMC Bulk Users update error:", e);
    }
  }

  static async getUserBusinessInfo(request: Api.IRequest, ctx: IContext) {
    try {
      const userID = request.pathParams?.userID;
      if (!userID) return ApiResponse.parameterRequired("userID");
      const { orgID } = ctx.user;
      const org = await Organizations.getOrganization(orgID, ctx);

      const tmcName = TMCOrganizations.getTMCNameFromOrg(org);
      if (!org.partnerFields || !tmcName) {
        return ApiResponse.invalidRequest("TMC is not configured for this organization");
      }
      const tmcClient: SpotnanaTMC = BaseTMC.createTMCClient(ctx, tmcName as TMCName, org);
      const tmcBusinessInfo = await tmcClient.getUserBusinessInfo(userID);
      return ApiResponse.ok(tmcBusinessInfo);
    } catch (e) {
      ctx.logger.error("TMC Get Business Info error:", e);
      return ApiResponse.serverError(e);
    }
  }

  static async getReceiptPrivate(request: Api.IRequest, ctx: IContext) {
    const bookingID = request.pathParams?.bookingID ?? null;
    if (!bookingID) {
      return ApiResponse.invalidRequest("BookingID not provided");
    }
    const mongo = new MongoBooking(ctx);
    const booking = await mongo.getBookingByID(bookingID);
    if (!booking) {
      return ApiResponse.notFound(`Booking with ID ${bookingID} not found`);
    }
    if (!_.isEqual(booking?.tmc?.tmcName, TMCName.spotnana)) {
      return ApiResponse.invalidRequest(`Receipts available only for ${TMCName.spotnana}`);
    }
    const receipt = await TMCTrips.getReceipt(ctx, booking);
    if (!receipt) {
      return ApiResponse.notFound("Receipt was not found");
    }
    return ApiResponse.ok(receipt);
  }

  static async syncUsersToTMC(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const body = request.requestBody;
    ctx.logger.verbose("Validating request...");
    const errors = Validators.SchemaValidator.validate(body, ctx.params?.OpenAPI.definitions);

    if (errors.length > 0) {
      ctx.logger.warn("Invalid request body", { errors });
      return ApiResponse.invalidRequest(errors[0].message);
    }

    if (ctx.user.orgID !== body.orgID) {
      return ApiResponse.forbidden("User is not a member of the organization");
    }

    const org: IOrganization = await Organizations.getOrganization(body.orgID, ctx);

    const tmcName = TMCOrganizations.getTMCNameFromOrg(org);
    if (!org.partnerFields || !tmcName) {
      return ApiResponse.invalidRequest("TMC is not configured for this organization");
    }

    const shouldTryMatchingUsers = Utils.asBool(
      request.queryParams?.shouldtrymatchingusers ?? "false",
    );
    const onlyUsersWithoutIntegrationInfo = Utils.asBool(
      request.queryParams?.onlyuserswithoutintegrationinfo ?? "false",
    );
    const { offset, orgID } = body;

    const options: IUserFilter = { archived: false };
    if (offset) {
      options.offset = offset;
    }
    const { items } = await Users.getAllUsers(ctx, options);

    const allUsers: IUser[] = items;
    let centerUsers: IUser[] = items;

    if (onlyUsersWithoutIntegrationInfo) {
      centerUsers = centerUsers.filter((item) => _.isEmpty(item.integrationInfo));
    }

    const userIDsWithPersonaByEmail = shouldTryMatchingUsers
      ? await TMCUsers.getUserIDsWithPersonaByEmail(org, ctx)
      : null;

    const tmcCostCenters = body.tmcCostCenters ?? [];

    const isSpotnanaDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID },
        user: { key: ctx.user.ID },
      },
      "release-spotnana-default-approver",
    );

    const resp: {
      fail: string[];
      failWithQueued: string[];
      next: string | null;
      skip: string[];
      success: string[];
    } = {
      success: [],
      fail: [],
      failWithQueued: [],
      skip: [],
      next: null,
    };
    const THIRTY_SECONDS_REMAINING = 30000;
    for (const user of centerUsers) {
      //set tmcCostCenter for user
      const tmcCostCenter = tmcCostCenters.find((item: TMCCostCenter) =>
        _.isEqual(item?.ID, user?.defaultCostCenter?.ID),
      );
      if (tmcCostCenter) {
        _.set(user, "tmcCostCenterID", tmcCostCenter?.tmcID);
      }
      if (isSpotnanaDefaultApproverEnabled && user.defaultApprover?.ID) {
        const defaultApproverUser = allUsers.find((item) => item.ID === user.defaultApprover?.ID);
        const defaultApproverExternalID =
          defaultApproverUser?.integrationInfo?.spotnana?.externalID;

        if (defaultApproverExternalID) {
          _.set(user, "tmcDefaultApproverId", defaultApproverExternalID);
        }
      }
      const lifetime = ctx.lambdaContext?.getRemainingTimeInMillis?.();
      if (lifetime && lifetime < THIRTY_SECONDS_REMAINING) {
        ctx.logger.info("forwarding to next lambda");
        const postRequest = Utils.getLambdaServiceRequest(
          "travel",
          3,
          0,
          "POST",
          "/v3.0/tmc/users",
          ctx,
        );
        postRequest.body = body;
        postRequest.body.offset = user.ID;
        await postRequest.send();
        resp.next = user.ID;
        ctx.logger.verbose("TMC User sync continuing", resp);
        return ApiResponse.ok(resp);
      }
      try {
        const existingExternalID = user.integrationInfo?.[tmcName]?.externalID;
        const userEmail = user.emailAddress.toLowerCase();
        const personaByEmail = userIDsWithPersonaByEmail?.[userEmail];
        if (existingExternalID) {
          // if the user is already linked for this tmc, skip
          ctx.logger.info(`user ${user.ID} already has an external ID: ${existingExternalID}`);
          resp.skip.push(user.ID);
          continue;
        } else if (shouldTryMatchingUsers && personaByEmail) {
          ctx.logger.info("Found user that doesn't have a TMC ID on our side", {
            emailAddress: user.emailAddress,
          });

          const { ID: tmcUserId, persona } = personaByEmail;

          await TMCUsers.sendTMCUserIDUpdateEvent({
            centerUserID: user.ID,
            tmcUserID: tmcUserId,
            orgID: org.ID,
            orgTMCName: tmcName,
            skipEvent: false,
            ctx,
            persona,
          });

          resp.success.push(user.ID);
          continue;
        }
        await TMCUsers.processUserCreate({ userData: user, userOrg: org, ctx });
        resp.success.push(user.ID);
      } catch (err) {
        // MAYBE: are there types of errors we can filter out as non-retryable?
        try {
          ctx.logger.error("TMC User create/update error:", err);

          if (!shouldTryMatchingUsers) {
            await TMCUsers.sendToDLQ({
              userData: user,
              orgID: org.ID,
              eventType: "create",
              entityType: "user",
              ctx,
            });
          }
          resp.failWithQueued.push(user.ID);
        } catch (e) {
          ctx.logger.error("TMC User create/update enqueue failed", e);
          resp.fail.push(user.ID);
        }
      }
    }
    ctx.logger.info("TMC User sync complete", resp);
    return ApiResponse.ok(resp);
  }

  static async syncCostCentersToTMC(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = request.queryParams?.orgid ?? null;

    if (!ctx.user.hasRole("CR") || !orgID) {
      return ApiResponse.forbidden("User is not allowed to call this API.");
    }
    const hasTMCCostCentersToggle = await FeatureTogglesV2.orgHasToggle(
      orgID,
      "tmc.costcenters.spotnana",
      ctx,
    );
    if (!hasTMCCostCentersToggle) {
      return ApiResponse.forbidden("Org is not allowed to call this API.");
    }
    const org: IOrganization = (await Organizations.getOrganization(orgID, ctx)) as IOrganization;

    const tmcName = TMCOrganizations.getTMCNameFromOrg(org);
    if (!org.partnerFields || !tmcName) {
      return ApiResponse.invalidRequest("TMC is not configured for this organization");
    }

    // Get all Spotnana CCs
    const tmcCCs = await TMCCostCenters.getAllCCs(ctx, org);

    // Get all Center org CCs
    const centerCCs = await CostCenters.get(ctx, {
      archived: false,
      includeSpenders: false,
      includeIntegrationInfo: true,
    } as any);
    const resp: {
      fail: { ID: string; tmcID?: string }[];
      skip: { ID: string; tmcID?: string }[];
      success: { ID: string; tmcID?: string }[];
    } = {
      success: [], // from Center to tmc
      fail: [], // from Center to tmc
      skip: [],
    };
    // map Center CCs and create in Spotnana if it doesn't exist
    for (const { integrationInfo, name, ID, parentID } of centerCCs) {
      // find and update if name exists
      // create in Spotnana if it doesn't exist
      const matchByID = tmcCCs.find((tmcCC) => tmcCC.id === integrationInfo?.spotnana?.externalID);
      if (matchByID) {
        resp.skip.push({ ID, tmcID: matchByID.id });
      } else {
        try {
          let newTmcCC = tmcCCs.find((tmcCC) => tmcCC.name?.toLowerCase() === name?.toLowerCase());
          if (!newTmcCC) {
            const parentCC = parentID && centerCCs?.find((cc) => cc.ID === parentID);
            const newTmcCCName = TMCCostCenters.getTMCCCName(
              { name, parentID },
              // @ts-expect-error TS2345
              parentCC,
              org.partnerFields.spotnana?.legalEntityID,
            );
            newTmcCC = await TMCCostCenters.createCC(ctx, org, { name: newTmcCCName });
          }

          // update Center CCs with integrationInfo.spotnana.externalID
          const updates = {
            ID,
            orgID,
            integrationInfo: {
              spotnana: {
                externalID: newTmcCC.id,
              },
            },
          };

          await CostCenterEventStore.writeEvent({
            orgID,
            eventType: "updateintegrationinfo",
            updates,
            ctx,
          });
          resp.success.push({ ID, tmcID: newTmcCC.id });
        } catch (e) {
          ctx.logger.error(`Failed to create CostCenter ${name} in TMC: `, e);
          resp.fail.push({ ID });
        }
      }
    }

    ctx.logger.info("TMC Cost Centers sync complete", resp);
    return ApiResponse.ok(resp);
  }

  static async syncTAorTMWithSpotnana(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = (request.queryParams?.orgid ?? null)!;
    const body = request.requestBody;
    const user: Partial<IUser> = body?.user;
    const spotnanaUserID: string = body?.spotnanaUserID;

    if (!user) {
      return ApiResponse.invalidRequest("user is not provided for sync");
    }

    if (_.isEmpty(user.travelArrangerOf) && _.isEmpty(user.travelArrangerOfInfo)) {
      return ApiResponse.invalidRequest(
        "user is not valid: travelArrangerOf and ravelArrangerOfInfo are empty",
      );
    }

    if (_.isEmpty(user.roles)) {
      return ApiResponse.invalidRequest("user is not valid: no roles");
    }

    if (!spotnanaUserID) {
      return ApiResponse.invalidRequest(
        "User is in the Center, but not in Spotnana. Unable to sync roles.",
      );
    }

    if (!ctx.user.hasRole("CR") || !orgID) {
      return ApiResponse.forbidden("User is not allowed to call this API.");
    }

    const org: IOrganization = (await Organizations.getOrganization(orgID, ctx)) as IOrganization;

    const tmcName = TMCOrganizations.getTMCNameFromOrg(org);
    if (!org.partnerFields || !tmcName) {
      return ApiResponse.invalidRequest("TMC is not configured for this organization");
    }

    const tmcClient = BaseTMC.createTMCClient(ctx, tmcName, org);

    const resp = await tmcClient.updateTravelArrangerOrTravelManagerRoles(
      user,
      spotnanaUserID,
      false,
    );

    return ApiResponse.ok(resp);
  }

  async invoke(event: any, ctx: Lambda.ILambdaContext): Promise<any> {
    event = transformEvent(event);
    return super.invoke(event, ctx);
  }

  static async createBooking(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const isAuto = request.queryParams?.isauto ?? false;
    const body = request.requestBody;
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.BookingPostRequest,
    );
    if (errors.length !== 0) {
      return ApiResponse.invalidRequest(errors[0].message);
    }

    const orgID = ctx.user.orgID ?? null;
    if (!orgID) {
      return ApiResponse.invalidRequest("Organization ID was not provided");
    }
    const userID = body.spenderUserID || (ctx.user.ID ?? null);
    if (!userID) {
      return ApiResponse.invalidRequest("User ID was not provided");
    }

    ctx.logger.verbose("Creating booking...");
    const mongo = new MongoBooking(ctx);
    const mongoSource = new MongoBookingSource(ctx);
    let booking: Booking | undefined;
    try {
      const bookingByExpenseID = await mongo.getBookingByExpenseID(body.expenseID);
      if (bookingByExpenseID) {
        return ApiResponse.invalidRequest("Booking for expenseID already exist");
      }

      const bookingType = Booking.getMerchantCategoryCodeBookingType(body.mcc);

      if (isAuto && !AllowedBookingTypeKeys.includes(bookingType as any)) {
        return ApiResponse.invalidRequest("Booking cannot be created automatically, invalid type");
      }

      const transaction: any = {};

      if (body.amount) {
        if (Number.isNaN(Number(body.amount))) {
          return ApiResponse.invalidRequest("Amount is NaN");
        }

        transaction.amount = Number(body.amount);
      }
      if (body.transactionDateTime) transaction.createdDateTime = body.transactionDateTime;
      if (body.mcc) transaction.mcc = body.mcc;
      if (body.merchantID) transaction.merchantID = body.merchantID;
      if (body.merchantName) transaction.merchantName = body.merchantName;

      await mongo.withTransaction(async () => {
        const userSource = UserBookingSource.create({
          type: bookingType,
          orgID,
          expenseID: body.expenseID,
          spenderUserID: userID,
          userID,
          transaction,
        });
        await mongoSource.upsertBookingSource(userSource);
        booking = Booking.createFromSource(userSource);

        if (AllowedBookingTypeKeys.includes(bookingType as any)) {
          booking[bookingType] = [];
        }
        booking.isOOP = true;

        booking = await mongo.createBooking(booking);
      });

      return ApiResponse.ok(booking);
    } catch (err) {
      const error = new CIDError(`Error on create booking ${booking}: `, {
        cause: err,
        details: { orgID, booking },
      });
      ctx.logger.error(error.message, { error });

      throw ApiResponse.serverError(err);
    }
  }

  private static async getOrganizationPolicies(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    try {
      const orgID = request.queryParams?.orgid;
      if (_.isNil(orgID)) {
        return ApiResponse.invalidRequest(ORG_ID_WAS_NOT_PROVIDED);
      }

      const policies = await Policies.getOrganizationPolicies(orgID, ctx);

      return ApiResponse.ok(policies);
    } catch (err) {
      ctx.logger.error("Error on get organization policies: ", {
        error: CIDError.exposeErrorProperties(err),
      });

      return err instanceof PoliciesHandlingError
        ? ApiResponse.invalidRequest(err)
        : ApiResponse.serverError(err);
    }
  }

  private static async validateRequest(
    request: Api.IRequest,
    ctx: IContext,
    isUserIDFromPath?: boolean,
  ) {
    const tmc = request.queryParams?.tmc;
    const userID = isUserIDFromPath ? request.pathParams?.userID : ctx.user.ID;
    const { orgID } = ctx.user;

    if (!tmc) {
      throw ApiResponse.invalidRequest("tmc was not provided");
    }
    if (!userID) {
      throw ApiResponse.invalidRequest("userID was not provided");
    }
    if (!orgID) {
      throw ApiResponse.invalidRequest("Organization ID was not provided");
    }
    const org: IOrganization = await Organizations.getOrganization(orgID, ctx).catch(() => {
      throw ApiResponse.invalidRequest(`Error getting organization with ID = ${orgID}`);
    });
    const user = await Users.getUserByID(ctx, userID).catch(() => {
      throw ApiResponse.invalidRequest(`Error getting user with ID = ${userID}`);
    });
    const tmcUserID = user.integrationInfo?.[tmc]?.externalID ?? null;
    if (!tmcUserID) {
      throw ApiResponse.invalidRequest(`Error getting tmc user ID by tmc = ${tmc}`);
    }
    return {
      tmc,
      orgID,
      org,
      user,
      tmcUserID,
    };
  }

  private static async getTokenForExchangeFromAuthProvider(ctx: IContext): Promise<string> {
    const authProvider = ctx.params?.authProvider;
    if (!authProvider) {
      throw new Error("authProvider is not available in the context");
    }

    const authProviderUser = await authProvider.getUserByEmail(ctx.user.emailAddress);
    if (!authProviderUser) {
      throw new Error("Could not find user in the auth provider.");
    }

    try {
      const apiToken = await authProvider.getUserApiToken({
        userID: authProviderUser.ID,
        orgID: ctx.user.orgID,
        description: "Token for exchange with TMC",
        expiresInMinutes: 5,
      });

      return apiToken.accessToken;
    } catch (error) {
      ctx.logger.error("Failed to get token for exchange.", {
        error,
      });

      throw error;
    }
  }

  static async getTMCTokenExchange(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { org } = await API.validateRequest(request, ctx);

    const fronteggEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-frontegg-integration",
    );

    const cognitoRefreshToken: string | undefined = request.requestBody?.refreshToken;
    if (_.isEmpty(cognitoRefreshToken) && !fronteggEnabled) {
      throw ApiResponse.invalidRequest("refreshToken was not provided");
    }

    let tokenForExchange: string | undefined;
    if (cognitoRefreshToken) {
      tokenForExchange = await Oauth.getTMCAccessToken(ctx, cognitoRefreshToken).catch((err) => {
        ctx.logger.error("Failed to get accessToken.", {
          error: CIDError.exposeErrorProperties(err),
          orgID: ctx.user.orgID,
          userID: ctx.user.ID,
        });
        throw ApiResponse.serverError();
      });
    }

    if (fronteggEnabled) {
      tokenForExchange = await API.getTokenForExchangeFromAuthProvider(ctx);
    }

    if (!tokenForExchange) {
      ctx.logger.error("Empty accessToken", { orgID: ctx.user.orgID, userID: ctx.user.ID });
      throw ApiResponse.serverError();
    }

    const response = await TMCTraveler.getTMCTokenExchange(ctx, org, tokenForExchange).catch(
      (err) => {
        ctx.logger.error("Failed to get TokenExchange.", {
          error: CIDError.exposeErrorProperties(err),
          orgID: ctx.user.orgID,
          userID: ctx.user.ID,
        });
        throw ApiResponse.serverError();
      },
    );

    if (_.isEmpty(response)) {
      ctx.logger.error("Empty TokenExchange response", {
        orgID: ctx.user.orgID,
        userID: ctx.user.ID,
      });
      throw ApiResponse.notFound();
    }

    return ApiResponse.ok(response);
  }

  private static async validateTmcOrg(ctx: IContext, tmc?: string): Promise<IOrganization> {
    if (!tmc) {
      throw ApiResponse.invalidRequest("TMC was not provided");
    }

    const { orgID } = ctx.user;
    const org: IOrganization = await Organizations.getOrganization(orgID, ctx).catch((err) => {
      ctx.logger.warn(`Error getting tmc org ${orgID}.`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.invalidRequest(`Error getting organization with ID = ${orgID}`, err);
    });

    if (!org?.partnerFields?.[tmc]?.orgID) {
      ctx.logger.warn("TMC orgID does not exist", { tmc });
      throw ApiResponse.invalidRequest("TMC orgID does not exist");
    }

    return org;
  }

  private static async getOrCreateUserSourceByExpenseID(
    booking: Booking<BookingType>,
    mongoSource: MongoBookingSource,
  ): Promise<UserBookingSource> {
    let userSource: UserBookingSource | undefined;
    if (booking.expenseID) {
      const mongoUserSource = await mongoSource.getBookingSourceByExpenseIDAndSource(
        booking.expenseID,
        BookingDataSource.user,
      );
      if (mongoUserSource) {
        userSource = BookingSource.asUserBookingSource(mongoUserSource);
      }
    }

    if (!userSource) {
      let transaction;
      if (booking?.transaction?.amount || booking?.transaction?.createdDateTime) {
        transaction = {};
        if (booking?.transaction?.amount) transaction.amount = booking.transaction.amount;
        if (booking?.transaction?.createdDateTime)
          transaction.createdDateTime = Time.normalizeDateTime(booking.transaction.createdDateTime);
      }

      userSource = UserBookingSource.create({
        type: booking.type,
        orgID: booking.orgID,
        expenseID: booking.expenseID,
        spenderUserID: booking.spenderUserID,
        userID: booking.userID,
        transaction,
      });
      await mongoSource.upsertBookingSource(userSource);
    }
    return userSource;
  }
}

/**
 * Take an incoming event and transform it if necessary to match the API
 * but still take advantage of metadata in the event.
 * @param event
 * @returns
 */
const transformEvent = (event: any): any => {
  if (Utils.getEventType(event) === "EventBusEvent") {
    // don't mutate existing event
    event = _.cloneDeep(event);
    // EventBusEvents are SNS events where we only forward entityType, eventType, and data portion of message
    const sns = event.Records[0].Sns;
    const message = _.isString(sns.Message) ? JSON.parse(sns.Message) : sns.Message;
    const { entityType } = message;
    const { eventType } = message;
    if (entityType === "organization" && eventType === "upsert") {
      const { changes } = message;
      let { data } = message;
      // merge changes into data
      // we care about the changes but only data gets passed to the default handler
      if (changes && !data.changes) {
        data = { ...data, changes };
        message.data = data;
        sns.Message = JSON.stringify(message);
      }
    }
  }
  return event;
};
