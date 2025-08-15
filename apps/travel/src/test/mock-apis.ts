import type {
  BookingDataSource,
  EntityType,
  IBooking,
  IBookingPagination,
  ILastSyncDateTime,
  MatchType,
  TMCName,
} from "@core/center-sdk";
import type { IApiCaller, IApiRequest, ILambdaErrorBody } from "@core/test-utils";
import {
  type LoyaltyInfo,
  type LoyaltyProgramsOption,
  type User as TMCUser,
  type TravelPreferences,
} from "@core/tmcs";

import type { TMCEmailPreferences } from "../Types";

export class TravelApi {
  constructor(private callAPI: IApiCaller) {}

  // eslint-disable-next-line max-params
  async createLastSync<T extends ILastSyncDateTime | ILambdaErrorBody = ILastSyncDateTime>(
    orgID: string,
    tmcName: TMCName,
    entityType: EntityType,
    queryParams?: IApiRequest["queryParams"],
    body?: object,
  ) {
    return await this.callAPI<T>({
      httpMethod: "POST",
      url: "/v3.0/lastsync/{orgID}/tmc/{tmcName}/entity/{entityType}",
      pathParams: { orgID, tmcName, entityType },
      queryParams,
      body,
    });
  }

  async getLastSync<
    T extends ILastSyncDateTime[] | ILambdaErrorBody = ILastSyncDateTime[],
  >(queryParams?: { entitytype?: string | EntityType; orgid?: string; tmcname?: string }) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/lastsync",
      pathParams: {},
      queryParams,
    });
  }

  async requestOrgSync(tmcName: TMCName, body: object) {
    return await this.callAPI({
      httpMethod: "POST",
      url: "/v3.0/sync/org-trips/{tmcName}",
      pathParams: {
        tmcName,
      },
      body,
    });
  }

  async requestTravelPoliciesSync(tmcName: TMCName, body: object) {
    return await this.callAPI({
      httpMethod: "POST",
      url: "/v3.0/sync/travel-policies/{tmcName}",
      pathParams: {
        tmcName,
      },
      body,
    });
  }
}

export class BookingsApi {
  constructor(private callAPI: IApiCaller) {}

  async createBooking<T = IBooking>(body: object) {
    return await this.callAPI<T>({
      httpMethod: "POST",
      url: "/v3.0/bookings",
      pathParams: {},
      body,
    });
  }

  async getMatches<
    T = {
      matchType: MatchType;
      matches: IBooking[];
    },
  >(bookingID: string) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/bookings/{bookingID}/matches",
      pathParams: { bookingID },
    });
  }

  async patchBooking<T = IBooking>(bookingID: string, body?: object[]) {
    return await this.callAPI<T>({
      httpMethod: "PATCH",
      url: "/v3.0/bookings/{bookingID}",
      pathParams: { bookingID },
      body,
    });
  }

  async getBookings<
    V = IBookingPagination,
    T extends Record<string, string> = {
      bookingid?: string;
      expenseid?: string;
      spenderid?: string;
    },
  >(queryParams: T) {
    return await this.callAPI<V>({
      httpMethod: "GET",
      url: "/v3.0/bookings",
      queryParams,
    });
  }

  async getBookingByID<V = IBooking>(bookingID: string) {
    return await this.callAPI<V>({
      httpMethod: "GET",
      url: "/v3.0/bookings/{bookingID}",
      pathParams: { bookingID },
    });
  }

  async removeBookingSource<V = IBooking>(bookingID: string, sourceName: BookingDataSource) {
    return await this.callAPI<V>({
      httpMethod: "DELETE",
      url: "/v3.0/bookings/{bookingID}/sourceIDs/{sourceName}",
      pathParams: {
        bookingID,
        sourceName,
      },
    });
  }
}

export class TravelerApi {
  constructor(private callAPI: IApiCaller) {}

  async getPersonalInfo<T = { spotnana: TMCUser }>(queryParams: Record<string, string> = {}) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler",
      queryParams,
    });
  }

  async getPersonalInfoMe<T = { spotnana: TMCUser }>(queryParams: Record<string, string> = {}) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler/me",
      queryParams,
    });
  }

  async getPersonalInfoByID<T = { spotnana: TMCUser }>(
    userID: string,
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler/{userID}",
      pathParams: { userID },
      queryParams,
    });
  }

  async updatePersonalInfo<T = { spotnana: TMCUser }>(
    body: object,
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler",
      queryParams,
      body,
    });
  }

  async updatePersonalInfoMe<T = { spotnana: TMCUser }>(
    body: object,
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler/me",
      queryParams,
      body,
    });
  }

  async updatePersonalInfoByID<T = { spotnana: TMCUser }>(
    body: object,
    queryParams: Record<string, string> = {},
    userID: string,
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler/{userID}",
      pathParams: { userID },
      queryParams,
      body,
    });
  }

  async getTravelPreferences<T = { spotnana: TravelPreferences }>(
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/travelPreferences",
      queryParams,
    });
  }

  async getTravelPreferencesMe<T = { spotnana: TravelPreferences }>(
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler/me/travelPreferences",
      queryParams,
    });
  }

  async getTravelPreferencesByID<T = { spotnana: TravelPreferences }>(
    queryParams: Record<string, string> = {},
    userID: string,
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler/{userID}/travelPreferences",
      pathParams: { userID },
      queryParams,
    });
  }

  async updateTravelPreferencesMe<T = { spotnana: TravelPreferences }>(
    body: object,
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler/me/travelPreferences",
      queryParams,
      body,
    });
  }

  async updateTravelPreferencesByID<T = { spotnana: TravelPreferences }>(
    body: object,
    queryParams: Record<string, string> = {},
    userID: string,
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler/{userID}/travelPreferences",
      pathParams: { userID },
      queryParams,
      body,
    });
  }

  async getEmailPreferences<T = TMCEmailPreferences>(queryParams: Record<string, string> = {}) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/emailPreferences",
      queryParams,
    });
  }

  async getEmailPreferencesMe<T = TMCEmailPreferences>(queryParams: Record<string, string> = {}) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler/me/emailPreferences",
      queryParams,
    });
  }

  async getEmailPreferencesByID<T = TMCEmailPreferences>(
    userID: string,
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler/{userID}/emailPreferences",
      queryParams,
      pathParams: { userID },
    });
  }

  // FIXME: this does not actually return void. At the moment, it's returning spotnana's API object, but I believe should be TMCEmailPreferences
  async updateEmailPreferences<T = void>(
    queryParams: Record<string, string> = {},
    body: object = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/emailPreferences",
      queryParams,
      body,
    });
  }

  // FIXME: this does not actually return void. At the moment, it's returning spotnana's API object, but I believe should be TMCEmailPreferences
  async updateEmailPreferencesMe<T = void>(
    queryParams: Record<string, string> = {},
    body: object = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler/me/emailPreferences",
      queryParams,
      body,
    });
  }

  // FIXME: this does not actually return void. At the moment, it's returning spotnana's API object, but I believe should be TMCEmailPreferences
  async updateEmailPreferencesByID<T = void>(
    queryParams: Record<string, string> = {},
    body: object = {},
    userID: string,
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler/{userID}/emailPreferences",
      queryParams,
      body,
      pathParams: { userID },
    });
  }

  async getLoyaltyPrograms<T = { spotnana: LoyaltyInfo[] }>(
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/loyaltyPrograms",
      queryParams,
    });
  }

  async getLoyaltyProgramsMe<T = { spotnana: LoyaltyInfo[] }>(
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler/me/loyaltyPrograms",
      queryParams,
    });
  }

  async getLoyaltyProgramsByID<T = { spotnana: LoyaltyInfo[] }>(
    queryParams: Record<string, string> = {},
    userID: string,
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/traveler/{userID}/loyaltyPrograms",
      queryParams,
      pathParams: { userID },
    });
  }

  async updateLoyaltyPrograms<T = { spotnana: LoyaltyInfo[] }>(
    queryParams: Record<string, string> = {},
    body?: object,
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/loyaltyPrograms",
      queryParams,
      body,
    });
  }

  async updateLoyaltyProgramsMe<T = { spotnana: LoyaltyInfo[] }>(
    queryParams: Record<string, string> = {},
    body?: object,
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler/me/loyaltyPrograms",
      queryParams,
      body,
    });
  }

  async updateLoyaltyProgramsByID<T = { spotnana: LoyaltyInfo[] }>(
    queryParams: Record<string, string>,
    body: object,
    userID: string,
  ) {
    return await this.callAPI<T>({
      httpMethod: "PUT",
      url: "/v3.0/traveler/{userID}/loyaltyPrograms",
      queryParams,
      body,
      pathParams: { userID },
    });
  }

  async getAirLoyaltyProgramsList<T = LoyaltyProgramsOption[]>(
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/airLoyaltyProgramsList",
      queryParams,
    });
  }

  async getHotelLoyaltyProgramsList<T = LoyaltyProgramsOption[]>(
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/hotelLoyaltyProgramsList",
      queryParams,
    });
  }

  async getCarLoyaltyProgramsList<T = LoyaltyProgramsOption[]>(
    queryParams: Record<string, string> = {},
  ) {
    return await this.callAPI<T>({
      httpMethod: "GET",
      url: "/v3.0/carLoyaltyProgramsList",
      queryParams,
    });
  }
}
