import * as _ from "lodash";

import {
  Airlines,
  BookingDataSource,
  BookingType,
  parseMerchantNameAndLocation,
  RentalRateIndicator,
  TravelDataUtils,
  type IAirfareDetails,
  type IBooking,
  type IExpense,
  type IExpenseSummary,
  type IHotelDetails,
  type ILevel2Hotel,
} from "@core/center-sdk";
import { CIDError, Time, Utils, type IContext, type RequireAtLeastOne } from "@core/common";

import { BookingSource } from ".";
import { Booking, type IProjectedBooking } from "../Booking";
import { BookingMatcher } from "../BookingMatcher";
import { matchTravelerName } from "../TravelerMatcher";

export type ILevel2SourceData = {
  augmented?: {
    airfare: IAirfareDetails[];
  };
} & IExpenseSummary;

/** Fake L2 airport codes used to designate fees and incidental charges */
const level2IncidentalFakeAirportCodes = new Set(["FEE", "XAO", "XAA"]);

export type IExpenseSourceData = {
  amount: IExpense["amount"];
  // @ts-expect-error TS2339
  cardLast4: IExpense["card"]["last4"];
  /** expense.dateTime is transactionDateTime */
  dateTime: IExpense["dateTime"];
  isTransactionSettled: IExpense["isTransactionSettled"];
  merchant: IExpense["merchant"];
  merchantData: IExpense["merchantData"];
  /** otherAmounts is a bucket for tracking additional amount values that an
   * expense may have had, e.g. the original larger auth'd amount for a
   * multi-airfare expense, which could be used to match L1 expense data to a
   * spotnana trip. */
  otherAmounts: IExpense["amount"][];
  status: IExpense["status"];
  transactionData: IExpense["transactionData"];
};

/**
 * This data structure started out holding only level2 data. However, it has been updated
 * to include other card/expense-level data. We could rename it to CardBookingSource but
 * that would require changing a lot of live data, which has too much risk at the moment.
 * TODO: refactor this to CardBookingSource in TRAV-1802
 */
export class Level2BookingSource extends BookingSource<BookingDataSource.level2> {
  public [BookingDataSource.level2]?: ILevel2SourceData;
  public expense?: IExpenseSourceData;
  // @ts-expect-error TS2564
  public amount: number;
  // @ts-expect-error TS2564
  public otherAmounts: number[];
  /**
   * Factory constructor that ensures ID and a few other properties are set properly.
   */

  public static create({
    type,
    orgID,
    expenseID,
    spenderUserID,
    userID,
  }: {
    orgID: string;
    type: BookingType;
    expenseID?: string;
    spenderUserID?: string;
    userID?: string;
  }): Level2BookingSource {
    return new this({
      ID: Utils.newID(),
      sourceName: BookingDataSource.level2,
      type,
      orgID,
      createdDateTime: Time.now(),
      updatedDateTime: Time.now(),
      expenseID,
      spenderUserID,
      userID,
    });
  }

  /**
   * Looks into an IExpense and/or IExpenseSummary object and returns the corresponding
   * BookingType enum. This assumes that the `expense-correlator` has separated any incoming
   * events that might have had multiple types of data on the same level2 event.
   */
  public static async getBookingType({
    ctx,
    expense,
    expenseSummary,
  }: {
    ctx: IContext;
  } & RequireAtLeastOne<{
    /** level1 expense data */
    expense: IExpense;
    /** level2 expense data */
    expenseSummary: IExpenseSummary;
  }>): Promise<BookingType> {
    // Type checking should prevent this, but just in case...
    if (!expense && !expenseSummary) {
      return BookingType.none;
    }

    // Look for clues in the merchant name properties that might allow us to identify the type
    // and bypass some of the slower/async checks below.
    const possibleNames = [expense?.merchant?.rawName, expense?.merchantData?.name];
    for (const rawName of possibleNames) {
      if (!rawName) continue;
      const name = rawName.trim();
      // Spotnana fees come formatted as:
      // SPOTNANA* F #############
      // AGENT FEE SPOTNANA TECH NY
      if (/^SPOTNANA\s*\*\s*F\s/i.test(name)) {
        return BookingType.fee;
      }
      if (/\bAGENT\s+FEE\b/i.test(name) && /\bSPOTNANA\b/i.test(name)) {
        return BookingType.fee;
      }
    }

    let bookingType = expense
      ? Booking.getMerchantCategoryCodeBookingType(expense?.merchant?.categoryCode)
      : BookingType.none;

    const { level2Data } = expenseSummary ?? {};
    if (level2Data) {
      const typeFromLevel2 =
        super._getBookingType({
          ctx,
          source: BookingDataSource.level2,
          hasAirfare: !_.isEmpty(level2Data.airfare),
          hasHotel: !_.isEmpty(level2Data.hotel),
          hasRental: !_.isEmpty(level2Data.rental),
          hasRail: !_.isEmpty(level2Data.rail),
        }) || BookingType.none;
      if (typeFromLevel2 != BookingType.none) {
        if (bookingType == BookingType.rail && typeFromLevel2 == BookingType.airfare) {
          // Bookings with level1 rail booking type should remain classified as rail,
          // even if the level2data contains airfare data (common with AmTrak).
        } else {
          bookingType = typeFromLevel2;
        }
      }
    }

    // We can bypass other checks if there is enough info to determine that this booking
    // is below the configured incidentalThresholdAmount.
    if (Booking.canBeIncidental(bookingType)) {
      const bookingMatcher = new BookingMatcher(ctx);
      const incidentalThresholdAmount =
        await bookingMatcher.getIncidentalThresholdAmount(bookingType);
      const amount = expense?.amount ?? expenseSummary?.amountDue;
      if (amount && incidentalThresholdAmount && amount < incidentalThresholdAmount) {
        return BookingType.misc;
      }
    }

    // TODO https://centerid.atlassian.net/browse/CV3-21526
    // In the future, we can look through other data in the expense, e.g. the L2/L3 "product"
    // list, for other hints that this is a fee rather than a regular booking.

    if (level2Data) {
      switch (bookingType) {
        case BookingType.airfare:
          {
            const flightLegs = level2Data.airfare?.[0]?.flightLegs;

            // No flight legs means this is some kind of incidental
            if (!flightLegs?.length) {
              return BookingType.misc;
            }

            // if l2 data has flightLegs, merchants will use a non-airport code to indicate they're fees/misc
            for (const leg of flightLegs) {
              if (
                (leg.destinationAirportCode &&
                  level2IncidentalFakeAirportCodes.has(leg.destinationAirportCode)) ||
                (leg.originAirportCode &&
                  level2IncidentalFakeAirportCodes.has(leg.originAirportCode))
              ) {
                return BookingType.fee;
              }
            }
          }
          break;

        case BookingType.vehicleRental:
          // no-op
          // CV3-22782 - properties in L2 are not reliable enough to make assumptions about downgraded type
          break;
        case BookingType.hotel:
          {
            // We can be pretty confident this is an incidental if we received L2 data but it's all blank.
            const hotel = level2Data.hotel?.[0];
            if (
              hotel &&
              _.isNil(hotel.folioName) &&
              _.isNil(hotel.arrivalDate) &&
              _.isNil(hotel.departureDate) &&
              _.isNil(hotel.customerServiceNumber) &&
              _.isNil(hotel.propertyPhoneNumber) &&
              _.isNil(hotel.roomRate) &&
              _.isNil(hotel.roomTax)
            ) {
              return BookingType.misc;
            }
          }
          break;
      }
    }
    return bookingType;
  }

  public async mergeLevel2Data({
    ctx,
    expense,
    expenseSummary,
  }: {
    ctx: IContext;
    expenseSummary: IExpenseSummary;
    expense?: IExpense;
  }): Promise<Level2BookingSource> {
    // Don't override rail booking type
    const bookingType =
      this.type === BookingType.rail
        ? BookingType.rail
        : await Level2BookingSource.getBookingType({ ctx, expense, expenseSummary });

    if (
      !bookingType ||
      (bookingType !== this.type &&
        bookingType !== BookingType.fee &&
        this.type !== BookingType.fee &&
        bookingType !== BookingType.misc &&
        this.type !== BookingType.misc)
    ) {
      // If the code in `Expenses.ts` is functioning properly, we should never reach this error.
      throw new Error("Attempt to merge invalid level2Data");
    }

    if (_.isEmpty(this.expense?.merchant)) {
      // How'd we get here with no merchant info?
      // Check logs to see if this is a problem this is after initial rollout.
      ctx.logger.warn("Level2BookingSource with no merchant info", {
        bookingSourceID: this.ID,
        expenseID: expenseSummary.ID,
      });
    }

    // This might have already been assigned, but let's make sure.
    if (!_.isEmpty(expenseSummary.userID)) {
      if (_.isEmpty(this.spenderUserID)) {
        this.spenderUserID = expenseSummary.userID;
      } else if (expenseSummary.userID != this.spenderUserID) {
        // We really shouldn't allow ourselves to get here, but don't yet
        // have enough data to know exactly how to handle this case if we do.
        ctx.logger.error("mismatched userIDs in level2Data and booking", {
          bookingID: this.ID,
          expenseID: expenseSummary.ID,
          level2UserID: expenseSummary.userID,
          bookingSpenderUserID: this.spenderUserID,
        });
      }
    }

    // If we need to, try to identify a traveler userID from the level2Data
    // TODO: modify this check so we can verify that this is the same travelerUserID and decide how to handle when it's not
    if (!this.userID && this.spenderUserID && expenseSummary?.level2Data) {
      try {
        const matchedTraveler = await matchTravelerName({
          ctx,
          spenderUserID: this.spenderUserID,
          level2Data: expenseSummary.level2Data,
          type: bookingType,
        });
        if (matchedTraveler?.userID) {
          this.userID = matchedTraveler.userID;
        }
      } catch (err) {
        ctx.logger.error("Error matching traveler name", {
          error: CIDError.exposeErrorProperties(err),
          spender: this.spenderUserID,
        });
      }
    }

    this.level2 = Level2BookingSource.normalizeLevel2Data(expenseSummary);
    _.set(this, "transaction.hasLevel2", true);
    if (this.level2.amountDue) this.addOtherAmount(this.level2.amountDue);

    return this;
  }

  public mergeExpenseData(_ctx: IContext, expense: IExpense): Level2BookingSource {
    if (!expense) {
      return this;
    }
    // the interface says it should exist so let's initialize it.
    if (_.isEmpty(this.expense?.otherAmounts)) {
      _.set(this, "expense.otherAmounts", []);
    }

    if (!_.isEmpty(expense?.merchant)) {
      _.set(this, "expense.merchant", expense.merchant);
    }
    if (!_.isEmpty(expense?.merchantData)) {
      _.set(
        this,
        "expense.merchantData",
        _.merge(this.expense?.merchantData || {}, expense.merchantData),
      );
    }

    // We don't need the confirmationNumber here, but per CV3-24865 its existence (for now) confirms this
    // expense as a hotel booking.
    const confirmationNumber = Level2BookingSource.extractVendorConfirmationNumberFromMerchantName(
      this.expense?.merchantData?.name ?? this.expense?.merchant?.rawName,
    );
    if (confirmationNumber) {
      this.type = BookingType.hotel;
    }

    if (!_.isNil(expense?.amount)) {
      _.set(this, "expense.amount", expense.amount);
      this.addOtherAmount(expense?.amount);
      this.amount = expense.amount;
    }
    if (!_.isEmpty(expense?.status)) {
      _.set(this, "expense.status", expense.status);
    }

    // Only adjust these values if we don't already have L2 data
    if (!this.transaction?.hasLevel2 || !this.level2?.ID) {
      if (_.isNil(this.level2?.amountDue)) {
        _.set(this, "level2.amountDue", expense.amount);
      }

      if (this.type === BookingType.airfare && this.expense?.merchant?.categoryCode) {
        const airlineMerchant = TravelDataUtils.getAirlineNameByMerchantCategoryCode(
          this.expense.merchant.categoryCode,
        );
        if (airlineMerchant.airlineName) {
          _.set(
            this,
            "level2.level2Data.airfare[0].issuingCarrierName",
            airlineMerchant.airlineName,
          );
          _.set(this, "level2.level2Data.airfare[0].issuingCarrier", airlineMerchant.carrierCode);
        }
      }
    }

    if (!_.isEmpty(expense?.card?.last4)) {
      _.set(this, "expense.cardLast4", expense?.card?.last4);
    }

    if (!_.isEmpty(expense?.transactionData)) {
      _.set(
        this,
        "expense.transactionData",
        _.merge(this.expense?.transactionData || {}, expense.transactionData),
      );
    }

    if (!_.isNil(expense.isTransactionSettled)) {
      _.set(this, "expense.isTransactionSettled", expense.isTransactionSettled);
    }

    if (!_.isEmpty(expense?.dateTime)) {
      _.set(this, "expense.dateTime", expense.dateTime);
    }

    return this;
  }

  /**
   * Separated from mergeExpenseData so it can be called on its own for events that might have
   * different (outdated but important for history) data than the live expense fed into mergeExpenseData.
   */
  public addOtherAmount(amount: number): Level2BookingSource {
    if (!_.isNil(amount)) {
      if (_.isEmpty(this.otherAmounts)) {
        _.set(this, "otherAmounts", [amount]);
      } else if (!this.otherAmounts.includes(amount)) {
        this.otherAmounts.push(amount);
      }

      // also add to historical location
      if (_.isEmpty(this.expense?.otherAmounts)) {
        _.set(this, "expense.otherAmounts", [amount]);
      } else if (!this.expense?.otherAmounts.includes(amount)) {
        this.expense?.otherAmounts.push(amount);
      }
    }
    return this;
  }

  public static normalizeLevel2Data(expenseSummary: IExpenseSummary): IExpenseSummary {
    const data = _.cloneDeep(expenseSummary);

    // Normalize and clean up data
    if (data.transactionDateTime) {
      // @ts-expect-error TS2322
      data.transactionDateTime = Time.normalizeDateTime(data.transactionDateTime);
    }
    if (data.postedDateTime) {
      // @ts-expect-error TS2322
      data.postedDateTime = Time.normalizeDateTime(data.postedDateTime);
    }

    if (data?.level2Data?.airfare) {
      for (const airfare of data?.level2Data?.airfare || []) {
        airfare.issueDate = Time.normalizeDate(airfare.issueDate) ?? undefined;
        airfare.issuingCarrier =
          Airlines.normalizeCarrierCode(airfare.issuingCarrier || null) ?? undefined;
        if (airfare.flightLegs) {
          for (const leg of airfare.flightLegs) {
            leg.arrivalTime = Time.normalizeTime(leg.arrivalTime, false) ?? undefined;
            leg.departureTime = Time.normalizeTime(leg.departureTime, false) ?? undefined;
            leg.travelDate = Time.normalizeDate(leg.travelDate) ?? undefined; // note: this gets renamed to departureDate during projection
            leg.carrierCode = Airlines.normalizeCarrierCode(leg.carrierCode || null) ?? undefined;
          }
        } else {
          airfare.flightLegs = []; // Ensure flightLegs is always an array
        }
      }
    }
    if (data?.level2Data?.hotel) {
      for (const hotel of data.level2Data.hotel) {
        hotel.arrivalDate = Time.normalizeDate(hotel.arrivalDate) ?? undefined;
        hotel.departureDate = Time.normalizeDate(hotel.departureDate) ?? undefined;
        hotel.customerServiceNumber = hotel.customerServiceNumber?.replace(/[^A-Z0-9]+/gi, "");
        hotel.propertyPhoneNumber = hotel.propertyPhoneNumber?.replace(/[^A-Z0-9]+/gi, "");
      }
    }
    if (data?.level2Data?.rail) {
      for (const rail of data?.level2Data?.rail || []) {
        rail.travelDate = Time.normalizeDate(rail.travelDate) ?? undefined;
      }
    }
    if (data?.level2Data?.rental) {
      for (const rental of data.level2Data.rental) {
        rental.checkoutDate = Time.normalizeDate(rental.checkoutDate) ?? undefined;
        rental.returnDate = Time.normalizeDate(rental.returnDate) ?? undefined;
        rental.customerServiceNumber = rental.customerServiceNumber?.replace(/[^A-Z0-9]+/gi, "");
        rental.rentalRateIndicator =
          Utils.getEnumByValue(RentalRateIndicator, rental.rentalRateIndicator?.toUpperCase()) ||
          RentalRateIndicator.Unknown;
      }
    }
    return data;
  }

  public project(bookingID: string): IProjectedBooking {
    const booking = super.project(bookingID);

    // If we have card data, it is not OOP.
    booking.isOOP = false;

    if (!_.isNil(this.amount)) {
      booking.transaction.amount = this.amount;
    }

    if (!_.isNil(this.otherAmounts)) {
      booking._search.otherAmounts = this.otherAmounts;
    }
    // We should always have this data now, but there are still some legacy records that do not.
    if (this.expense) {
      booking.transaction.expenseStatus = this.expense.status;
      if (this.expense.cardLast4) {
        booking.transaction.cardLast4 = this.expense.cardLast4;
      }
      booking.transaction.createdDateTime =
        Time.normalizeDateTime(this.expense.dateTime) ?? undefined;
      booking.transaction.isSettled = this.expense.isTransactionSettled;
      booking.transaction.mcc = this.expense?.merchant?.categoryCode ?? undefined;

      booking.transaction.merchantID = this.expense?.merchant?.ID;
      booking.transaction.merchantName = this.expense?.merchant?.name;
      if (
        _.isEmpty(booking.transaction.merchantName) &&
        !_.isEmpty(this.expense?.merchant?.rawName)
      ) {
        const merchantInfo = parseMerchantNameAndLocation(this.expense.merchant.rawName);
        booking.transaction.merchantName = merchantInfo.submerchantName || merchantInfo.name;
      }

      const tmcName = this.identifyTMCMerchant();
      if (tmcName) {
        booking.isUnmanaged = false;
        booking.tmc.hasTMC = true;
        booking.tmc.tmcName = tmcName;
      } else if (booking.type === BookingType.unknown) {
        booking.isUnmanaged = true;
      }

      // CV3-24865: project confirmation number for possible perfect match
      const confirmationNumber =
        Level2BookingSource.extractVendorConfirmationNumberFromMerchantName(
          this.expense?.merchantData?.name,
        );

      if (confirmationNumber) {
        booking.confirmationNumber = confirmationNumber;
        // CV3-24865 calls out only hotel, may need to re-vist possibly opening up unknown matches later
        booking.type = BookingType.hotel;
      }
    }

    if (this.level2) {
      booking.transaction.hasLevel2 = !!this.transaction?.hasLevel2;
      booking.transaction.cardLast4 = this.level2.last4 ?? booking.transaction.cardLast4;
      booking.transaction.amount = _.isNumber(this.level2.amountDue)
        ? this.level2.amountDue
        : this.expense?.amount; // Override level1 amount with level2
      booking.transaction.createdDateTime =
        this.level2.transactionDateTime || booking.transaction.createdDateTime;
      // if we have a postedDate, we are settled
      booking.transaction.isSettled = !!(
        this.level2.postedDateTime ?? booking.transaction.isSettled
      );

      // Level2 data can contain info from various types. The stitching algorithm
      // will safely ensure that only the correct properties are exposed, so let's
      // project everything we can. The main use case for this is related to COR-1663
      // where L2 data is identified as incidental/unknown but there is a user or TMC
      // override that provides a more accurate type.
      if (this.level2.level2Data) {
        const { level2Data } = this.level2;

        if (level2Data.airfare) {
          booking.airfare = [];
          for (const airfare of level2Data.airfare) {
            const bookingAirfare: IAirfareDetails = {
              ..._.cloneDeep(_.omit(airfare, ["flightLegs"])),
              flightLegs: [],
            };
            if (airfare.flightLegs?.length && airfare.flightLegs.length > 0) {
              for (const leg of airfare.flightLegs) {
                bookingAirfare.flightLegs?.push({
                  ..._.cloneDeep(_.omit(leg, ["travelDate"])),
                  departureDate: leg.travelDate,
                });
              }
            }
            bookingAirfare.issueDate = airfare?.issueDate || booking?.transaction?.createdDateTime;
            booking.airfare.push(bookingAirfare);
          }
        }

        if (Array.isArray(level2Data.hotel)) {
          booking.hotel = level2Data.hotel.map((entity: ILevel2Hotel): IHotelDetails => {
            const {
              folioName,
              arrivalDate,
              departureDate,
              customerServiceNumber,
              propertyPhoneNumber,
              roomRate,
              roomTax,
            } = entity;
            return {
              arrivalDate,
              departureDate,
              folioName,
              checkInDate: arrivalDate,
              checkOutDate: departureDate,
              customerServiceNumber,
              propertyPhoneNumber,
              roomRate,
              roomTax,
              merchantName: booking.transaction.merchantName,
            };
          });
        }

        if (level2Data.rail) {
          booking.rail = [];
          for (const rail of level2Data.rail) {
            booking.rail.push({
              ..._.cloneDeep(_.omit(rail, ["travelDate"])),
              departureDate: rail.travelDate,
            });
          }
        }

        if (level2Data.rental) {
          booking.vehicleRental = level2Data.rental;
        }
      }
    }

    // Certain types of bookings match against merchant properties embedded in the level2 data.
    // If we didn't get this information from elsewhere, at least inject the merchant name so
    // we have a better chance of matching.
    if (booking.transaction.merchantName) {
      if (
        [BookingType.hotel, BookingType.misc, BookingType.none].includes(booking.type) &&
        !booking.hotel?.[0]
      ) {
        _.set(booking, "hotel[0].merchantName", booking.transaction.merchantName);
      } else if (
        [BookingType.vehicleRental, BookingType.misc, BookingType.none].includes(booking.type)
      ) {
        _.set(booking, "vehicleRental[0].rentalCompany", booking.transaction.merchantName);
      }
    }

    // Is this a credit?
    if (booking.transaction.amount && booking.transaction.amount < 0) {
      booking.isCredit = true;
    }

    return booking;
  }

  /**
   * Check expense source originates from a TMC merchant
   * @returns the TMC name, or undefined if this is not from an identifiable TMC merchant
   */
  public identifyTMCMerchant(): IBooking["tmc"]["tmcName"] {
    const name = this.expense?.merchantData?.name ?? this.expense?.merchant?.rawName;
    if (!name) {
      return undefined;
    }

    // Spotnana comes in various formats
    // SPOTNANA* F #############
    // SPOTNANA*#############
    // AGENT FEE SPOTNANA TECH NY
    // SPTHOTEL*############# (hotel charges from Spotnana bookings, FIR-694)
    if (/spotnana|spthotel/i.test(name)) {
      return BookingDataSource.spotnana;
    }

    return undefined;
  }

  /** Get vendor confirmation number from merchant name */
  public static extractVendorConfirmationNumberFromMerchantName(
    name: string | undefined,
  ): string | undefined {
    if (!name) {
      return undefined;
    }

    const trimmed = name.trim();

    // Spotnana hotel/booking: SPOTNANA*<digits>
    const spotnanaMatch = trimmed.match(/^spotnana\*(\d+)\b/i);
    if (spotnanaMatch) {
      return spotnanaMatch[1];
    }

    // Spotnana hotel charges often appear as SPTHOTEL*<digits> on the card (FIR-694 / B-08W)
    const spthotelMatch = trimmed.match(/^spthotel\*(\d+)\b/i);
    if (spthotelMatch) {
      return spthotelMatch[1];
    }

    return undefined;
  }
}
