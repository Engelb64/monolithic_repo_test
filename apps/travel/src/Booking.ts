import * as _ from "lodash";

import {
  BookingDataSource,
  BookingType,
  getBookingType,
  type BookingPlatform,
  type IAirfareDetails,
  type IBooking,
  type IBookingMatchResults,
  type IBookingSourceID,
  type IHotelDetails,
  type IRailDetails,
  type IVehicleDetails,
} from "@core/center-sdk";
import { RoleCode, Time, Utils, type IContext } from "@core/common";

import { BookingProjector } from "./BookingProjector";
import { BookingSourceEventExpenseState, type IProjectBooking } from "./bookingSource";
import { extractUsersByTravelArranger } from "./Utils";

/**
 * Users are allowed to change the type of Bookings originally with type==unknown,
 * but for now we need to restrict this to a specific list.
 */
export const allowedTypeOverridesForUnknown = new Set([
  BookingType.airfare,
  BookingType.hotel,
  BookingType.vehicleRental,
  BookingType.rail,
  BookingType.misc,
  // TODO https://centerid.atlassian.net/browse/CV3-21447 ? BookingType.limo,
  // TODO https://centerid.atlassian.net/browse/CV3-21526 ? BookingType.fee,
]);

export const allowedTypeIncidentalsForMisc = new Set([
  BookingType.airfare,
  BookingType.hotel,
  BookingType.vehicleRental,
]);

type IBookingSearchProps = {
  /**
   * Additional amounts related to this booking (e.g. the original auth amount
   * for a multi-airfare transaction, or the "whole trip amount" from spotnana.
   */
  otherAmounts?: number[];
};

/**
 * When projecting a booking, we include a _search property that is written to
 * mongodb, but not read from it. This ensures we set proper typing on its
 * values, and that we write it to the database whenever appropriate.
 */
export type IProjectedBooking<T extends BookingType = BookingType> = {
  _search: IBookingSearchProps;
} & IBooking<T>;

export type IBookingPagination = {
  count: number;
  items: Booking[];
  offset: string;
  totalCount: number;
};

export class Booking<T extends BookingType = BookingType> implements IProjectedBooking<T> {
  // @ts-expect-error TS2564
  public ID: string;
  // @ts-expect-error TS2564
  public orgID: string;
  // @ts-expect-error TS2564
  public type: T;
  // @ts-expect-error TS2564
  public allowedTypes: BookingType[];
  public startDate?: string;
  public endDate?: string;
  public createdDateTime?: string;
  public updatedDateTime?: string;
  public sourceIDs: IBookingSourceID[] = [];
  public expenseID?: string;
  public userID?: string; // traveler's user ID (from IBooking)
  public spenderUserID?: string;
  // @ts-expect-error TS2564
  public isCredit: boolean;
  // @ts-expect-error TS2564
  public isOOP: boolean | null;
  public isUnmanaged?: boolean;
  public platform?: BookingPlatform;
  // @ts-expect-error TS2564
  public transaction: IBooking["transaction"];
  // @ts-expect-error TS2564
  public tmc: IBooking["tmc"];
  public confirmationNumber?: string;

  public matchResults?: IBookingMatchResults | null;

  // @ts-expect-error TS2564
  public _search: IBookingSearchProps;
  // TODO: add fare/rental amount here

  airfare?: T extends BookingType.airfare ? IAirfareDetails[] : never;
  hotel?: T extends BookingType.hotel ? IHotelDetails[] : never;
  vehicleRental?: T extends BookingType.vehicleRental ? IVehicleDetails[] : never;
  rail?: T extends BookingType.rail ? IRailDetails[] : never;

  static create = <BT extends BookingType = BookingType>({
    type,
    orgID,
    spenderUserID,
    userID,
  }: {
    orgID: string;
    type: BT;
    spenderUserID?: string;
    userID?: string;
  }): Booking<BT> => {
    const booking = new Booking<BT>();
    booking.ID = Utils.newID();
    booking.orgID = orgID;
    booking.type = type;
    booking.allowedTypes = [...new Set([type, BookingType.none])];
    booking.createdDateTime = Time.now();
    booking.updatedDateTime = Time.now();
    booking.sourceIDs = [];
    booking.spenderUserID = spenderUserID;
    booking.userID = userID;
    booking.isUnmanaged = false;
    booking.transaction = { hasLevel2: false, isSettled: false };
    booking.tmc = { hasTMC: false };
    return booking;
  };

  public static createFromSource<BT extends BookingType = BookingType>(
    source: IProjectBooking,
  ): Booking<BT> {
    const booking = new Booking<BT>();
    booking.ID = Utils.newID();
    booking.type = source.type as unknown as BT; // Force this compatible with generic T
    booking.orgID = source.orgID;
    booking.createdDateTime = Time.now();
    booking.updatedDateTime = Time.now();
    booking.sourceIDs = [
      {
        sourceName: source.sourceName,
        sourceID: {
          ID: source.ID,
          orgID: source.orgID,
        },
        // Lock the source if it has an expenseID
        locked: !_.isEmpty(source.expenseID),
      },
    ];
    booking.expenseID = source.expenseID;
    booking.spenderUserID = source.spenderUserID;
    booking.userID = source.userID;

    // Return the new booking, with all properties projected
    // @ts-expect-error TS2322
    return new BookingProjector(booking, [source]).project();
  }

  public static createFromJson<T extends BookingType = BookingType>(
    booking: Partial<IBooking<T>>,
  ): Booking<T> {
    return _.assign(new Booking(), booking);
  }

  public static getMerchantCategoryCodeBookingType(code: string | null | undefined): BookingType {
    return getBookingType(code);
  }

  public async canBeModifiedByCurrentUser(ctx: IContext): Promise<boolean> {
    // Owner
    if (ctx.user.ID === this.spenderUserID) {
      return true;
    }

    // Travel Manager, CR, etc.
    if (
      ctx.callerHasAdminAccess() ||
      ctx.user.hasRole(RoleCode.TM) ||
      ctx.user.hasRole(RoleCode.EA)
    ) {
      return true;
    }

    // No spender? (typescript sanity check)
    if (!this.spenderUserID) {
      return false;
    }

    // Delegate
    if (ctx.user.hasRole(RoleCode.expenseDelegate)) {
      const expenseDelegateOf = new Set(ctx.user.delegateOf?.map((item) => item?.ID));
      if (expenseDelegateOf.has(this.spenderUserID)) {
        return true;
      }
    }

    if (ctx.user.hasRole(RoleCode.travelArranger)) {
      const travelArrangerOfUsers = await extractUsersByTravelArranger(ctx, ctx.user);
      const travelArrangerOf = new Set<string>(travelArrangerOfUsers.map(({ ID }) => ID));
      if (travelArrangerOf.has(this.spenderUserID)) {
        return true;
      }
    }

    // Otherwise ... denied!
    return false;
  }

  public static canBeIncidental(bookingType: BookingType): boolean {
    return allowedTypeIncidentalsForMisc.has(bookingType);
  }

  /** Gets a source for this booking (if it exists) by its sourceName */
  public getSource(sourceName: BookingDataSource): IBookingSourceID | null {
    return _.find(this.sourceIDs, (s) => s.sourceName === sourceName) ?? null;
  }

  public hasSource(sourceName: BookingDataSource): boolean {
    return this.getSource(sourceName) != null;
  }

  /**
   * Basic consistency checks that this booking has enough valid data to
   * warrant a booking-updated|created notification.
   */
  public shouldNotify(): boolean {
    if (!_.isEmpty(this.expenseID)) {
      switch (this.type) {
        // Check a bit deeper because we don't want to notify if we only have level1 data
        case BookingType.airfare:
          return !_.isEmpty(this.airfare);
        case BookingType.hotel:
          return !_.isEmpty(this.hotel);
        // Amtrak can result in level2 data with airfare properties
        case BookingType.rail:
          return true;
        case BookingType.vehicleRental:
          return !_.isEmpty(this.vehicleRental);
        // TODO: https://centerid.atlassian.net/browse/TRAV-1274
        // case BookingType.limo:
        // 	return true;
        case BookingType.misc:
          // for TRAV-1668 & TRAV-1584
          return true;
        case BookingType.fee:
          return true;
        case BookingType.unknown:
          return true;
        case BookingType.none:
          return true;
      }
    }
    return false;
  }

  /**
   * Returns a string corresponding to the state of the expense associated with this source.
   * This info is (for now) only used for BookingSource.events audit/metrics properties.
   * We could also try to set a "deleted" state but those bookings/expenses won't stick around
   * very long after being deleted, and this way we can track the state they were in when
   * the "deleted" event is logged.
   */
  public expenseState(): BookingSourceEventExpenseState | undefined {
    if (this.hasSource(BookingDataSource.level2)) {
      if (this.transaction?.hasLevel2 === true) {
        return BookingSourceEventExpenseState.level2;
      }
      return this.transaction?.isSettled
        ? BookingSourceEventExpenseState.settled
        : BookingSourceEventExpenseState.pending;
    }
    return undefined;
  }

  /**
   * Returns true if this booking is allowed to match/merge with other bookings.
   * A booking is allowed to match unless it has both level2 and TMC source data.
   */
  public canMatchOtherBookings(): boolean {
    let hasLevel2 = false;
    let hasTMC = false;
    let hasUser = false;
    for (const source of this.sourceIDs) {
      switch (source.sourceName) {
        case BookingDataSource.level2:
          hasLevel2 = true;
          break;
        case BookingDataSource.spotnana:
          hasTMC = true;
          break;
        case BookingDataSource.user:
          hasUser = true;
          break;
      }
    }
    // We shouldn't be trying to match bookings without at least one "first class" source
    if (!hasLevel2 && !hasTMC && !hasUser) {
      throw new Error("attempt to match booking with no level2/TMC/user data source");
    }
    // No need to match if we already have TMC and either user or level2 data
    return !(hasTMC && (hasUser || hasLevel2));
  }

  /**
   * Returns true if this booking is safe to be deleted because it is not associated with an
   * expense or any "first class" data source.
   */
  public isSafeToDelete(): boolean {
    if (!_.isEmpty(this.expenseID)) {
      return false;
    }
    for (const source of this.sourceIDs) {
      switch (source.sourceName) {
        case BookingDataSource.level2:
        case BookingDataSource.spotnana:
          return false;
      }
    }
    return true;
  }
}
