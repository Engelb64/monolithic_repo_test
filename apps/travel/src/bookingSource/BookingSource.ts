import _ from "lodash";

import { BookingDataSource, BookingType, type IBooking } from "@core/center-sdk";
import { Time, type IActivityEvent, type IContext, type Optional } from "@core/common";
import { Trace } from "@core/logger";

import {
  AmadeusBookingSource,
  Level2BookingSource,
  SpotnanaBookingSource,
  UserBookingSource,
  type IAmadeusSourceData,
  type IExpenseSourceData,
  type ILevel2SourceData,
} from ".";
import type { IProjectedBooking } from "../Booking";
import type { TMCSpotnanaTripDetailsSyncSQSMsg } from "../Types";

/** Thrown by project() functions to indicate that BookingProjector should skip that particular source. */
export const SKIP_PROJECTION = "SKIP THIS PROJECTION";

export enum BookingSourceEventType {
  create = "create",
  update = "update",
  attach = "attach",
  detach = "detach",
}

export enum BookingSourceEventExpenseState {
  pending = "pending",
  settled = "settled",
  level2 = "level2",
}

export type IBookingSourceEvent<T = BookingSourceEventType> = {
  values: {
    bookingID?: string;
    // expense state for card sources; see Booking.expenseState()
    expenseState?: BookingSourceEventExpenseState | undefined;
    isUserRequest?: boolean | undefined;
    // misc detail. Try to format as 'reason:detail;...'
    note?: string;
    previousBookingID?: string;
    userID?: string; // userID responsible for triggering this event
  } & (T extends BookingSourceEventType.attach
    ? {
        // 'default' should be used for transferring a source to a newly-created Booking container
        attachType: "default" | "user" | "good" | "perfect";
        attachConfidence?: number | null;
        changeExpense?: boolean;
        changeSpender?: boolean;
      }
    : T extends BookingSourceEventType.detach
      ? {
          detachType: "delete" | "mergeTo";
          changeExpense?: boolean;
          changeSpender?: boolean;
        }
      : T extends BookingSourceEventType.update
        ? {
            attachConfidence?: 1;
            // corresponds to note = match-promoted:${expenseID}
            attachType?: "perfect";
          }
        : object);
} & IActivityEvent<T>;

export type IBookingSource<S extends BookingDataSource = BookingDataSource> = {
  ID: string;

  /** Audit trail events */
  events: IBookingSourceEvent[];

  orgID: string;

  /** The name of the source for this data */
  sourceName: S;

  type: BookingType;

  /** top level calculated amount, to facilitate more generic queries */
  amount?: number;

  /** The booker's userID (if available), for better matching with sources that don't have expense context */
  bookerUserID?: string;

  // These refer to the booking record itself and do not reflect
  // times on the content of the booking.
  createdDateTime?: string;

  /**
   * Locked to a specific expense?
   * This will be set to an expenseID if it came from a trustworthy source like level2data, or if
   * BookingMatcher has determined with 100% certainty that this source should be associated with
   * a specific expense (e.g. by matching against level2 data). When this value is set, the
   * corresponding Booking.sourceIDs[].locked value will also be set to true.
   */
  expenseID?: string;

  /** top level calcuated other amounts, to facilitate fuzzy matches */
  otherAmounts?: number[];

  /** The spender's userID (if available), for better matching with sources that don't have expense context */
  spenderUserID?: string;

  transaction?: IBooking["transaction"];

  updatedDateTime?: string;

  // Raw data from each possible data source
  // Which property exists depends on the sourceName
  [BookingDataSource.level2]?: S extends BookingDataSource.level2 ? ILevel2SourceData : never;
  expense?: S extends BookingDataSource.level2 ? IExpenseSourceData : never; // TODO: refactor this in TRAV-1802
  [BookingDataSource.amadeus]?: S extends BookingDataSource.amadeus ? IAmadeusSourceData : never;
  [BookingDataSource.spotnana]?: S extends BookingDataSource.spotnana
    ? TMCSpotnanaTripDetailsSyncSQSMsg
    : never;
  [BookingDataSource.user]?: S extends BookingDataSource.user ? Partial<IBooking> : never;

  // The traveler's userID (if available), who may not be the same user attached to the expense.
  userID?: string;
};

/** Separate interface for callable functions, so we can differentiate POJO from classes */
export type IProjectBooking<S extends BookingDataSource = BookingDataSource> = {
  /**
   * Each source must be able to project its data into an IProjectedBooking. If it can't, or
   * the projected data wouldn't be useful, it should throw SKIP_PROJECTION to indicate that
   * it should be skipped.
   */
  project(bookingID: string): IProjectedBooking;
} & IBookingSource<S>;

export class BookingSource<S extends BookingDataSource>
  implements IProjectBooking<S>, IBookingSource<S>
{
  // @ts-expect-error TS2564
  public ID: string;
  // @ts-expect-error TS2564
  orgID: string;

  // @ts-expect-error TS2564
  type: BookingType;

  // The booker's userID (if available), for better matching with sources that don't have expense context
  bookerUserID?: string;

  // The spender's userID (if available), for better matching with sources that don't have expense context
  spenderUserID?: string;

  // The traveler's userID (if available), who may not be the same user attached to the expense.
  userID?: string;

  // Locked to a specific expense?
  expenseID?: string;

  /** true if this booking is a credit/refund */
  // @ts-expect-error TS2564
  isCredit: boolean;

  /** true if this booking was NOT paid for with a CenterCard */
  isOOP?: boolean;

  // These refer to the booking record itself and do not reflect
  // times on the content of the booking.
  createdDateTime?: string;
  updatedDateTime?: string;

  // The name of the source for this data
  // @ts-expect-error TS2564
  sourceName: S;

  transaction?: IBooking["transaction"];

  events: IBookingSourceEvent[];

  public static isTMCSource(booking: IBookingSource): boolean {
    switch (booking.sourceName) {
      case BookingDataSource.spotnana:
        return true;
    }
    return false;
  }

  public static asLevel2BookingSource(
    booking: Optional<IBookingSource, "events">,
  ): Level2BookingSource {
    if (!booking) {
      // @ts-expect-error TS2322
      return null;
    }
    if (booking.sourceName === BookingDataSource.level2) {
      return new Level2BookingSource(booking);
    }
    throw new Error(`Cannot convert ${booking.sourceName} to Level2BookingSource`);
  }

  public static asAmadeusBookingSource(
    booking: Optional<IBookingSource, "events">,
  ): AmadeusBookingSource {
    if (!booking) {
      // @ts-expect-error TS2322
      return null;
    }
    if (booking.sourceName === BookingDataSource.amadeus) {
      return new AmadeusBookingSource(booking);
    }
    throw new Error(`Cannot convert ${booking.sourceName} to AmadeusBookingSource`);
  }

  public static asSpotnanaBookingSource(
    booking: Optional<IBookingSource, "events">,
  ): SpotnanaBookingSource {
    if (!booking) {
      // @ts-expect-error TS2322
      return null;
    }
    if (booking.sourceName === BookingDataSource.spotnana) {
      return new SpotnanaBookingSource(booking);
    }
    throw new Error(`Cannot convert ${booking.sourceName} to SpotnanaBookingSource`);
  }

  public static asUserBookingSource(
    booking: Optional<IBookingSource, "events">,
  ): UserBookingSource {
    if (!booking) {
      // @ts-expect-error TS2322
      return null;
    }
    if (booking.sourceName === BookingDataSource.user) {
      return new UserBookingSource(booking);
    }
    throw new Error(`Cannot convert ${booking.sourceName} to UserBookingSource`);
  }

  public static fromJSON(json: Optional<IBookingSource, "events">): IProjectBooking {
    switch (json.sourceName) {
      case BookingDataSource.amadeus:
        return BookingSource.asAmadeusBookingSource(json);
      case BookingDataSource.level2:
        return BookingSource.asLevel2BookingSource(json);
      case BookingDataSource.spotnana:
        return BookingSource.asSpotnanaBookingSource(json);
      case BookingDataSource.user:
        return BookingSource.asUserBookingSource(json);
    }
  }

  /**
   * Parses a matrix of boolean checks to return a corresponding BookingType, or null.
   * For legacy reasons, this does not return BookingType.none.
   */
  protected static _getBookingType({
    ctx,
    hasAirfare,
    hasHotel,
    hasRail,
    hasRental,
    source,
  }: {
    ctx: IContext;
    hasAirfare: boolean;
    hasHotel: boolean;
    hasRail: boolean;
    hasRental: boolean;
    source: BookingDataSource;
  }): BookingType | null {
    // lodash auto-casts boolean to number
    if (_.sum([hasAirfare, hasHotel, hasRental, hasRail]) > 1) {
      const errMsg = `Invalid ${source} data found with multiple types`;
      const errData = { hasAirfare, hasHotel, hasRental, hasRail };
      // Trace/warn about this so we can identify cases that we should be
      // handling elsewhere, but we don't want to prevent the match from
      // proceeding. Anyone looking into this should be able to find the
      // full event details by correlating the requestID in the logs.
      Trace.exception(new Error(errMsg), { extra: errData, level: "warning" });
      ctx.logger.error(errMsg, errData);
    }

    // Because we're only warning about bookings with multiple types of
    // data, prefer the "most important" type rather than "all or nothing".
    switch (true) {
      case hasAirfare:
        return BookingType.airfare;
      case hasHotel:
        return BookingType.hotel;
      case hasRental:
        return BookingType.vehicleRental;
      case hasRail:
        return BookingType.rail;
    }
    return null;
  }

  constructor(bookingSource: Optional<IBookingSource, "events">) {
    _.assign(this, bookingSource);

    // Backfill legacy data that might be missing some properties
    // @ts-expect-error TS2565
    if (!this.events) {
      this.events = [];
    }
  }

  /** helper function to construct a IBookingSourceEvent */
  public static constructEvent<T = BookingSourceEventType>(
    type: T,
    values: IBookingSourceEvent<T>["values"],
  ): IBookingSourceEvent<T> {
    return {
      type,
      timeStamp: Time.now(),
      values,
    };
  }

  public project(bookingID: string): IProjectedBooking {
    const booking: IProjectedBooking = {
      ID: bookingID,
      orgID: this.orgID,
      type: this.type,
      allowedTypes: [...new Set([this.type, BookingType.none])],
      spenderUserID: this.spenderUserID,
      userID: this.userID,
      expenseID: this.expenseID,
      isCredit: false, // Default to false so we don't have to support null; will be overridden by card data.
      isOOP: null, // controversial take: assume OOP until we overwrite this in a card booking source
      createdDateTime: this.createdDateTime,
      updatedDateTime: this.updatedDateTime,
      bookerUserID: this.bookerUserID,
      sourceIDs: [
        {
          sourceName: this.sourceName,
          sourceID: {
            ID: this.ID,
            orgID: this.orgID,
          },
          // True if this source is locked to a specific expenseID
          locked: !_.isEmpty(this.expenseID),
        },
      ],
      transaction: {
        hasLevel2: false,
        isSettled: false,
      },
      tmc: {
        hasTMC: false,
      },
      _search: {
        otherAmounts: [],
      },
    };
    // Initialize the type-data property so it's not `never` (per IBooking)
    booking[booking.type] = [];

    // Copy over any additional properties from this.transaction that have been set
    if (this.transaction) {
      for (const [key, value] of Object.entries(this.transaction)) {
        if (!_.isNil(value)) {
          booking.transaction[key] = value;
        }
      }
    }

    return booking;
  }
}
