import { ApiResponse, Utils, type IContext } from "@core/common";

import { Airlines, type IAirline } from "./Airlines";
import { Airports, type IAirport } from "./Airports";
import { CarLoyaltyPrograms } from "./CarLoyaltyPrograms";
import { Countries } from "./Countries";
import type { IBooking, IBookingPagination, IBookingPatch, IBookingRecord } from "./IBooking";

export * from "./IBooking";
export * from "./ITrip";
export * from "./IGroupEvent";
export * from "./ILastSyncDateTime";
export * from "./MerchantCategoryCode";
export * from "./SpotnanaPNRPropMapper";

type GetBookingsInput = {
  expenseID?: string;
  limit?: string;
  offset?: string;
  spenderid?: string;
};

type UpdateBookingInput = {
  body: IBookingPatch[];
  bookingID: string;
  queryParams?: Record<string, string | boolean>;
};

export enum UserType {
  guest = "guest",
  employee = "employee",
  all = "",
}

export enum TMCName {
  spotnana = "spotnana",
}

export class TravelDataUtils {
  static getAirportByCode(airportCode: string): IAirport {
    const airport = Airports.getByCode(airportCode);
    return (
      airport || {
        code: airportCode,
        name: "",
        iso_country: "",
        countryName: "",
        municipality: "",
      }
    );
  }

  static getCountryNameByCode(countryCode: string): string {
    const country = Countries.getByIsoCode(countryCode);
    return country?.name || "";
  }

  static getAirlineByCode(carrierOrPrefixCode: string): IAirline {
    return Airlines.getByCode(carrierOrPrefixCode);
  }

  static getAirlineNameByCode(carrierOrPrefixCode: string): string {
    return Airlines.getAirlineNameByCode(carrierOrPrefixCode);
  }

  static getAirlineNameByMerchantCategoryCode(mcc: string | number): IAirline {
    return Airlines.getAirlineByMerchantCategoryCode(mcc);
  }

  static async getReceipt(ctx: IContext, bookingID: string, orgID: string): Promise<Buffer> {
    const request = Utils.getLambdaServiceRequest(
      //Created timeout 60 sec for request (sometimes process get spotnana receipt file 40+ sec)
      "travel",
      3,
      0,
      "GET",
      "/v3.0/bookings/{bookingID}/receipt/private",
      ctx,
      { httpOptions: { timeout: 60000 } },
    );
    request.queryParams = {
      orgid: orgID,
    };
    request.pathParams = { bookingID };
    const receipt = await request.send();
    if (!receipt) {
      throw ApiResponse.notFound(`No receipt files for booking ${bookingID}`);
    }
    return Buffer.from(receipt, "base64");
  }

  static async getBookings(
    ctx: IContext,
    { expenseID, spenderid, limit, offset }: GetBookingsInput,
  ): Promise<IBookingPagination | null> {
    const request = Utils.getLambdaServiceRequest("travel", 3, 0, "GET", "/v3.0/bookings", ctx);
    request.queryParams = {};
    if (expenseID) request.queryParams.expenseid = expenseID;
    if (spenderid) request.queryParams.spenderid = spenderid;
    if (limit) request.queryParams.limit = limit;
    if (offset) request.queryParams.offset = offset;

    const bookings = await request.send();
    return bookings ?? null;
  }

  static createBooking(ctx: IContext, body: IBookingRecord, isAuto?: boolean): Promise<IBooking> {
    const request = Utils.getLambdaServiceRequest("travel", 3, 0, "POST", "/v3.0/bookings", ctx);
    if (isAuto) request.queryParams = { isauto: isAuto };
    request.body = body;
    return request.send();
  }

  static updateBooking(
    ctx: IContext,
    { bookingID, body, queryParams = {} }: UpdateBookingInput,
  ): Promise<IBooking> {
    const request = Utils.getLambdaServiceRequest(
      "travel",
      3,
      0,
      "PATCH",
      "/v3.0/bookings/{bookingID}",
      ctx,
    );
    request.pathParams = {
      bookingID,
    };
    request.queryParams = { ...queryParams };
    request.body = body;
    return request.send();
  }

  static getCarLoyaltyPrograms() {
    return CarLoyaltyPrograms.getAll().map((item) => ({
      ID: item?.companyCode,
      name: `${item?.company} - ${item?.loyaltyProgram}`,
    }));
  }

  static syncTMCCostCenters(ctx: IContext, tmc: TMCName, orgID: string): Promise<ApiResponse> {
    const request = Utils.getLambdaServiceRequest(
      "travel",
      3,
      0,
      "POST",
      "/v3.0/tmc/costcenters/sync",
      ctx,
      {
        httpOptions: { timeout: 60000 },
      },
    );
    request.queryParams = { tmc, orgid: orgID };
    return request.send();
  }
}

export { default as AirlineServiceClassMapper } from "./AirlineServiceClassMapper";
export { default as CarRentalClassMapper, type IACRISSDetails } from "./CarRentalClassMapper";
export { type ICountry, Countries } from "./Countries";
export {
  type ISpotnanaTravelPreferences,
  SpotnanaTravelPreferencesTypes,
} from "./SpotnanaTravelPreferencesTypes";
export { type IAirline, Airlines } from "./Airlines";
export { Airports, type IAirport } from "./Airports";
