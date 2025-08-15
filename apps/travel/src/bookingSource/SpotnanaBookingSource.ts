import * as _ from "lodash";

import {
  BookingDataSource,
  BookingType,
  CarPNRDataMap,
  CommonPNRProperties,
  HotelPNRDataMap,
  Merchants,
  type IBooking,
  type IHotelAddress,
  type IHotelDetails,
  type IMerchant,
  type IVehicleDetails,
} from "@core/center-sdk";
import { CIDError, Time, Utils, type IContext } from "@core/common";
import { Trace } from "@core/logger";
import { SpotnanaPnrHandler, type Name, type PostalAddress } from "@core/tmcs";

import { BookingSource } from ".";
import type { IProjectedBooking } from "../Booking";
import type { TMCSpotnanaTripDetailsSyncSQSMsg } from "../Types";

// as we add support to create and project support add to this list
export const SUPPORTED_TYPES = [BookingType.airfare, BookingType.hotel, BookingType.vehicleRental];

type ISpotnanaSourceData = {
  amount: number;
  /**
   * otherAmounts is a bucket for tracking additional amount values that a PNR may
   * have had, e.g. the original total amount and a smaller amount that accounts
   * for an airline seat-upgrade fee that MasterCard might have charged separately.
   */
  otherAmounts: number[];
  cardID?: string;
} & TMCSpotnanaTripDetailsSyncSQSMsg;

// Some of the methods are duplicated in cid-fake-data/src/Spotnana.ts
// until circular dependencies resolved and code moved to shared libraries
// Please update code in both places

export class SpotnanaBookingSource extends BookingSource<BookingDataSource.spotnana> {
  // @ts-expect-error TS2564
  public [BookingDataSource.spotnana]: ISpotnanaSourceData;

  // @ts-expect-error TS2564
  public amount: number;
  /**
   * otherAmounts is a bucket for tracking additional amount values that a PNR may
   * have had, e.g. the original total amount and a smaller amount that accounts
   * for an airline seat-upgrade fee that MasterCard might have charged separately.
   */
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
    bookerUserID,
    userID,
  }: {
    orgID: string;
    type: BookingType;
    bookerUserID?: string;
    expenseID?: string;
    spenderUserID?: string;
    userID?: string;
  }): SpotnanaBookingSource {
    if (!SUPPORTED_TYPES.includes(type)) {
      throw new Error("Spotnana booking source currently only supports airfare");
    }
    return new this({
      ID: Utils.newID(),
      type,
      sourceName: BookingDataSource.spotnana,
      orgID,
      createdDateTime: Time.now(),
      updatedDateTime: Time.now(),
      expenseID,
      spenderUserID,
      bookerUserID,
      userID,
    });
  }

  /**
   * Looks into an TMCSpotnanaTripDetailsSyncSQSMsg object and returns the corresponding BookingType enum,
   * or null if no match is found. This assumes we have already split the incoming data
   */
  public static getBookingType(
    ctx: IContext,
    spotnanaData: TMCSpotnanaTripDetailsSyncSQSMsg,
  ): BookingType | null {
    return super._getBookingType({
      ctx,
      source: BookingDataSource.spotnana,
      hasAirfare: !_.isEmpty(spotnanaData.pnrInfo?.pnrDetails?.airPnr),
      hasHotel: !_.isEmpty(spotnanaData.pnrInfo?.pnrDetails?.hotelPnr),
      hasRental: !_.isEmpty(spotnanaData.pnrInfo?.pnrDetails?.carPnr),
      hasRail: false, // Spotnana doesn't currently include rail data
    });
  }

  public async mergeSpotnanaData(
    ctx: IContext,
    spotnanaData: TMCSpotnanaTripDetailsSyncSQSMsg,
    cardID?: string,
  ): Promise<SpotnanaBookingSource> {
    this.spotnana = SpotnanaBookingSource.normalizeSpotnanaData(ctx, spotnanaData, cardID);
    // add to top level
    this.amount = this.spotnana.amount;

    const { otherAmounts } = this.spotnana;
    if (!_.isNil(spotnanaData.actualTotalAmount) && spotnanaData.actualTotalAmount != this.amount) {
      otherAmounts.push(spotnanaData.actualTotalAmount);
    }
    this.addOtherAmounts(otherAmounts);

    const [code, merchantName] = this.extractMerchantCodeAndName(ctx, spotnanaData);

    const bookingType = SpotnanaBookingSource.getBookingType(ctx, spotnanaData);
    // only filter by type if it a known supported type
    const isSupportedType = bookingType && SUPPORTED_TYPES.includes(bookingType);
    const bookingTypeForMerchantSearch = isSupportedType ? bookingType : undefined;

    const searchWords: string[] = [];
    if (merchantName) {
      searchWords.push(merchantName);
    }
    if (code) {
      searchWords.push(code);
    }
    if (searchWords.length == 0) {
      ctx.logger.info("Spotnana PNR missing identifiable merchant info", {
        sourceID: this.ID,
        pnrID: spotnanaData.pnrInfo?.pnrId,
      });
    } else {
      try {
        const merchantResp = await Merchants.getMerchantByKeywords(
          ctx,
          searchWords,
          bookingTypeForMerchantSearch,
        );

        let merchant: IMerchant | undefined = undefined;
        const totalItems = merchantResp?.pagination?.totalItems ?? 0;
        if (totalItems === 1) {
          [merchant] = merchantResp.items;
        } else if (totalItems > 1) {
          // The merchant code might not be a unique match, but we can still try to find a unique result by name/keywords.
          const lcMerchant = merchantName?.toLowerCase();
          merchant = merchantResp.items.find((m) => lcMerchant == m.name.toLowerCase());
          if (!merchant && lcMerchant) {
            const merchants = merchantResp.items.filter((m) =>
              m.keywords
                ?.map((kw) => {
                  return kw.toLowerCase();
                })
                .includes(lcMerchant),
            );
            if (merchants?.length == 1) {
              [merchant] = merchants;
            }
          }
        }

        if (merchant) {
          _.set(this, "transaction.merchantID", merchant.ID);
          _.set(this, "transaction.merchantName", merchant.name);
          _.set(this, "transaction.mcc", merchant.mcc);
        } else {
          const msg = `Failed to find travel merchant by keyword: ${code}, ${merchantName}`;
          const details = { code, merchantName };
          if (Utils.isProductionEnvironment(ctx)) {
            // always log and trace for prod
            ctx.logger.warn(msg, details);
            Trace.research(msg, "CV3-24904", { extra: details });
          } else {
            // only verbose in other environments
            ctx.logger.verbose(msg, details);
          }
        }
      } catch (e) {
        const newErr = new CIDError(
          `Failed to find travel merchant by keyword: ${code}, ${merchantName}`,
          {
            cause: e,
          },
        );
        ctx.logger.error(newErr.message, { error: e });
        Trace.exception(newErr);
      }
    }
    return this;
  }

  /**
   * extract merchant code and name from Pnr
   * code is maps to loyalty code in case of vehicle rentals
   * code maps to chain code in case of hotel
   * code maps to airline code in case of airfare
   */
  private extractMerchantCodeAndName(
    ctx: IContext,
    spotnanaData: TMCSpotnanaTripDetailsSyncSQSMsg,
  ): [code: string | null, name: string | null] {
    const pnr = spotnanaData.pnrInfo;
    if (!pnr) {
      return [null, null];
    }

    switch (SpotnanaBookingSource.getBookingType(ctx, spotnanaData)) {
      case BookingType.airfare:
        return SpotnanaPnrHandler.extractIssuingCarrier(pnr);
      case BookingType.vehicleRental:
        return [
          _.get(pnr, CarPNRDataMap.rentalCompanyCode) ?? null,
          _.get(pnr, CarPNRDataMap.rentalCompany) ?? null,
        ];
      case BookingType.hotel:
        return [
          _.get(pnr, HotelPNRDataMap.hotelChainCode) ?? null,
          _.get(pnr, HotelPNRDataMap.hotelName) ?? null,
        ];
    }

    return [null, null];
  }

  /**
   * Separated from mergeSpotnana so it can be called on its own for events that might have
   * different (outdated but important for history) data than the live pnr.
   */
  public addOtherAmounts(amounts: number[]): SpotnanaBookingSource {
    const otherAmountsSet = new Set(this.otherAmounts);
    for (const amount of amounts) {
      otherAmountsSet.add(amount);
    }

    this.otherAmounts = [...otherAmountsSet].sort();

    return this;
  }

  // Normalizing dates in pnr format; and add actualTotalAmount
  public static normalizeSpotnanaData(
    ctx: IContext,

    spotnanaSourceData: TMCSpotnanaTripDetailsSyncSQSMsg,
    cardID?: string,
  ): ISpotnanaSourceData {
    const normalized: ISpotnanaSourceData = {
      ...spotnanaSourceData,
      ...SpotnanaPnrHandler.getAllPossibleAmounts(spotnanaSourceData.pnrInfo || null, ctx),
      cardID,
    };
    if (_.isNil(normalized.actualTotalAmount)) {
      normalized.actualTotalAmount = normalized.amount;
    }

    if (spotnanaSourceData.pnrInfo) {
      // @ts-expect-error TS18048
      spotnanaSourceData.pnrInfo.updatedAt.iso8601 = Time.normalizeDateTime(
        spotnanaSourceData.pnrInfo.updatedAt?.iso8601,
        undefined,
        true,
      );
      // @ts-expect-error TS18048
      spotnanaSourceData.pnrInfo.createdAt.iso8601 = Time.normalizeDateTime(
        spotnanaSourceData.pnrInfo.createdAt?.iso8601,
        undefined,
        true,
      );
      spotnanaSourceData.pnrInfo.bookingHistory?.forEach((bookingHistory) => {
        // @ts-expect-error TS18048
        bookingHistory.bookingInfo.updatedDateTime.iso8601 = Time.normalizeDateTime(
          bookingHistory.bookingInfo?.updatedDateTime?.iso8601,
          undefined,
          true,
        );
      });
    }
    if (normalized.pnrInfo?.pnrDetails?.airPnr) {
      for (const flightLeg of normalized.pnrInfo.pnrDetails.airPnr.itineraryInfo?.legs ?? []) {
        flightLeg.flights.forEach((flight) => {
          // @ts-expect-error TS2322
          flight.flightInfo.arrivalDateTime.iso8601 = Time.normalizeDateTime(
            flight.flightInfo.arrivalDateTime.iso8601,
            undefined,
            true,
          );
          // @ts-expect-error TS2322
          flight.flightInfo.departureDateTime.iso8601 = Time.normalizeDateTime(
            flight.flightInfo.departureDateTime.iso8601,
            undefined,
            true,
          );
        });
      }
    } else if (normalized.pnrInfo?.pnrDetails?.hotelPnr) {
      SpotnanaBookingSource.normalizeHotelPnr(normalized);
    } else if (normalized.pnrInfo?.pnrDetails?.carPnr) {
      const checkoutDate = _.get(normalized.pnrInfo, CarPNRDataMap.checkoutDate);
      const returnDate = _.get(normalized.pnrInfo, CarPNRDataMap.returnDate);
      _.set(
        normalized,
        CarPNRDataMap.checkoutDate,
        Time.normalizeDateTime(checkoutDate, undefined, true),
      );
      _.set(
        normalized,
        CarPNRDataMap.returnDate,
        Time.normalizeDateTime(returnDate, undefined, true),
      );
    }
    return normalized;
  }

  // Convert Spotnana PNR data to IBooking model
  public project(bookingID: string): IProjectedBooking {
    const booking = super.project(bookingID);

    booking.tmc.hasTMC = true;
    booking.tmc.tmcName = BookingDataSource.spotnana;
    booking.tmc.usesSharedPaymentCard = SpotnanaPnrHandler.usesSharedPaymentCard(
      this.spotnana?.pnrInfo,
    );

    // By definition, TMC bookings are managed
    booking.isUnmanaged = false;

    const cardNumbers = SpotnanaPnrHandler.getCardLast4(this.spotnana?.pnrInfo || null);
    if (cardNumbers.length > 0) {
      [booking.transaction.cardLast4] = cardNumbers;
      booking.transaction.cardID = this.spotnana?.cardID;
      booking.isOOP = !this.spotnana?.cardID; // not OOP if we have a center card
    } else {
      booking.isOOP = null;
    }

    booking._search.otherAmounts = this.otherAmounts || [];

    // Leave this commented out. PNRs can be created days/weeks ahead of when they are charged.
    // Until we switch to the v3 API and get access to actual charge dates, the default record
    // createdDateTime is the most accurate matching value for our needs.
    // if (!_.isNil(this.spotnana?.pnrInfo?.createdAt?.iso8601)) {
    // 	booking.transaction.createdDateTime = Time.normalizeDateTime(this.spotnana?.pnrInfo.createdAt.iso8601);
    // }
    booking.transaction.createdDateTime = booking.createdDateTime;

    if (!_.isNil(this.amount)) {
      booking.transaction.amount = this.amount;
    }

    // Is this a credit?
    if (booking.transaction.amount && booking.transaction.amount < 0) {
      booking.isCredit = true;
      // We really shouldn't see this from spotnana. Trace it so we can figure out how to handle it if we do see it.
      Trace.exception(new Error("spotnana booking with negative amount"), {
        extra: { pnrID: this.spotnana?.pnrInfo?.pnrId, tripID: this.spotnana?.tripID },
        level: "warning",
      });
    }

    booking.tmc.bookingID = this.spotnana?.pnrInfo?.pnrId;
    booking.tmc.tripID = this.spotnana?.tripID;

    if (this.spotnana?.pnrInfo?.pnrDetails.airPnr) {
      booking.airfare = SpotnanaPnrHandler.mapToAirfareDetails(this.spotnana?.pnrInfo);
    } else if (this.spotnana?.pnrInfo?.pnrDetails.hotelPnr) {
      this.projectHotel(booking);
    } else if (this.spotnana?.pnrInfo?.pnrDetails.carPnr) {
      this.projectVehicleRental(booking);
    }

    return booking;
  }

  private projectHotel(booking: IBooking<BookingType>) {
    const hotelPnr = this.spotnana?.pnrInfo?.pnrDetails.hotelPnr;
    const { bookingInfo = {}, roomInfos = [] } = hotelPnr?.reservationInfo ?? {};
    const { vendorConfirmationNumber, checkInDate, checkInTime, checkOutDate, checkOutTime } =
      bookingInfo;
    const { phone, name, address = {} as PostalAddress } = hotelPnr?.hotelInfo ?? {};
    const [roomInfo] = roomInfos;

    const nightlyRate = roomInfo?.roomRateInfo?.nightlyRate[0];
    // converted amounts seem to be to Org currency
    const roomRate = SpotnanaPnrHandler.extractSpotnanaAmount(nightlyRate?.base);
    const roomTax = SpotnanaPnrHandler.extractSpotnanaAmount(nightlyRate?.tax);
    const renterNameObj = _.get(
      this.spotnana?.pnrInfo,
      "travelerDetails[0].travelerInfo.user.name",
      {},
    ) as Name;
    // NOTE: there are different formats for address, for exampele some with all the info in addressLines, so we may need to revisit this
    const [address1, address2, address3] = address.addressLines || [];
    const addr: IHotelAddress = {
      address1,
      address2,
      address3,
      city: address?.locality,
      state: address?.administrativeArea,
      postalCode: address?.postalCode,
      country: address?.regionCode,
    };
    const hotel: IHotelDetails = {
      folioName: vendorConfirmationNumber,
      arrivalDate: Time.normalizeDate(checkInDate?.iso8601) ?? undefined,
      departureDate: Time.normalizeDate(checkOutDate?.iso8601) ?? undefined,
      customerServiceNumber: phone?.[0], // level2 usually just matches phone, but are instances of diff
      propertyPhoneNumber: phone?.[0],
      roomRate,
      roomTax,
      merchantName: name,
      renterName: `${renterNameObj.family1}, ${renterNameObj.given}`,
      checkInDate: Time.normalizeDate(checkInDate?.iso8601) ?? undefined,
      checkInTime: Time.normalizeTime(checkInTime?.iso8601, false) ?? undefined,
      checkOutDate: Time.normalizeDate(checkOutDate?.iso8601) ?? undefined,
      checkOutTime: Time.normalizeTime(checkOutTime?.iso8601, false) ?? undefined,
      address: addr,
    };

    // CV3-24865: project confirmation number for perfect match
    booking.confirmationNumber = vendorConfirmationNumber;

    booking.hotel = [hotel];
  }

  private projectVehicleRental(booking: IBooking<BookingType>) {
    const pnr = this.spotnana?.pnrInfo;

    const carRental: IVehicleDetails = {
      // The following fields come directly from ACx level2
      checkoutDate: _.get(pnr, CarPNRDataMap.checkoutDate),
      rentalAgreementNumber: _.get(pnr, CarPNRDataMap.rentalAgreementNumber),
      customerServiceNumber: _.get(pnr, CarPNRDataMap.customerServiceNumber),
      rentalLocationCity: _.get(pnr, CarPNRDataMap.rentalLocationCity), // Where auto was rented
      rentalLocationState: _.get(pnr, CarPNRDataMap.rentalLocationState), // State or Province where auto was rented
      rentalLocationCountry: _.get(pnr, CarPNRDataMap.rentalLocationCountry), // Country where the vehicle was rented
      rentalLocationID: _.get(pnr, CarPNRDataMap.rentalLocationID), // Agency code, phone #, or address abbreviation used to identify the auto rental
      rentalClassID: _.get(pnr, CarPNRDataMap.rentalClassID),
      // rentalRateIndicator: "D",
      // rentalRate: ,
      renterName: `${_.get(pnr, CommonPNRProperties.renterFirstName)} ${_.get(
        pnr,
        CommonPNRProperties.renterLastName,
      )}`,
      // programCode: undefined, // Identifies special circumstances such as frequent renter
      returnCity: _.get(pnr, CarPNRDataMap.returnCity),
      returnState: _.get(pnr, CarPNRDataMap.returnState),
      returnCountry: _.get(pnr, CarPNRDataMap.returnCountry),
      returnDate: _.get(pnr, CarPNRDataMap.returnDate),
      returnLocationID: _.get(pnr, CarPNRDataMap.returnLocationID),
      // totalMiles: 0,
      rentalClassName: _.get(pnr, CarPNRDataMap.rentalClassName),
      rentalCompany: _.get(pnr, CarPNRDataMap.rentalCompany),
    };

    booking.vehicleRental = [carRental];

    // spec calls to compare transaction date with checkout date for Vehicle, so override if we can.
    // Fall back to the return date if the checkout date isn't available (not ideal but still likely
    // to be closer to the transaction than the booking's creation date).
    const likelyTransactionDate = Time.normalizeDateTime(
      carRental.checkoutDate || carRental.returnDate,
    );
    if (likelyTransactionDate) {
      booking.transaction.createdDateTime = likelyTransactionDate;
    }

    // CV3-24865: project confirmation number for perfect match
    booking.confirmationNumber = _.get(pnr, CarPNRDataMap.rentalAgreementNumber);
  }

  private static normalizeHotelPnr(
    normalized: TMCSpotnanaTripDetailsSyncSQSMsg,
  ): TMCSpotnanaTripDetailsSyncSQSMsg {
    const hotelPnr = normalized.pnrInfo?.pnrDetails.hotelPnr;
    // normalize all the dateTimes
    const { bookingInfo } = hotelPnr?.reservationInfo ?? {};
    // @ts-expect-error TS18048
    bookingInfo.checkInDate.iso8601 = Time.normalizeDate(bookingInfo?.checkInDate?.iso8601);
    // @ts-expect-error TS18048
    bookingInfo.checkInTime.iso8601 = Time.normalizeTime(bookingInfo?.checkInTime?.iso8601, false);
    // @ts-expect-error TS18048
    bookingInfo.checkOutDate.iso8601 = Time.normalizeDate(bookingInfo?.checkOutDate?.iso8601);
    // @ts-expect-error TS18048
    bookingInfo.checkOutTime.iso8601 = Time.normalizeTime(
      bookingInfo?.checkOutTime?.iso8601,
      false,
    );
    return normalized;
  }
}
