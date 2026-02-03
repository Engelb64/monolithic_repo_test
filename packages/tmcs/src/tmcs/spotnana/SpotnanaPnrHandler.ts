import * as _ from "lodash";

import {
  AirPNRDataMap,
  BookingType,
  Card,
  CarPNRDataMap,
  TravelDataUtils,
  Users,
  type IAirfareDetails,
} from "@core/center-sdk";
import { CIDError, Time, type IContext, type IUser } from "@core/common";
import { Trace } from "@core/logger";

import {
  BookerInfoRoleEnum,
  ComSpotnanaObtMasterModelsCarRateComponentComponentTypeEnum,
  CreditCardAccessAccessTypeEnum,
  NameSuffixEnum,
  PaymentInfoAccessTypeEnum,
  type CarRateDetails,
  type FareAmount,
  type FlightInfo,
  type FlightLeg,
  type FlightSeat,
  type Money,
  type Pnr,
  type TNormalizedBookerInfo,
  type TNormalizedPaymentInfos,
  type TNormalizedTravelerInfo,
  type TTravelerName,
} from ".";

// as we add support to create and project support add to this list
export const SUPPORTED_TYPES = [BookingType.airfare, BookingType.hotel, BookingType.vehicleRental];

export class SpotnanaPnrHandler {
  /**
   * The last4 is stored in pnrInfo.paymentInfos, and it should only have 1* credit card (Spotnana has a bug where they send duplicated cc's)
   */
  public static getCardLast4(pnrInfo: Pnr | null): string[] {
    if (!pnrInfo) {
      return [];
    }
    const cardNumbers = new Set<string>();
    const addCardNumber = (number: string | null | undefined): void => {
      if (number && number.length >= 4) {
        cardNumbers.add(number.slice(-4));
      }
    };
    // Trace a couple edge cases in prod (test data in stage will set these off too often)
    if (process.env.TSID_ENVIRONMENT === "prod") {
      if (pnrInfo.paymentInfos.length === 0) {
        // a PNR can be paid with credits, but we don't support that yet
        Trace.exception(new Error("PNR with no credit card information"), {
          extra: { pnrID: pnrInfo.pnrId },
          level: "warning",
        });
      } else if (pnrInfo.paymentInfos.length > 1) {
        Trace.exception(new Error("PNR with more than 1 credit card"), {
          extra: { pnrID: pnrInfo.pnrId },
          level: "warning",
        });
      }
    }
    for (const paymentInfo of pnrInfo.paymentInfos || []) {
      addCardNumber(paymentInfo?.card?.number);
    }
    return [...cardNumbers];
  }

  /**
   * Matches a last4 against a user's cards. Public so it can be mocked in tests.
   *
   * @deprecated This should be able to be removed as part of https://centerid.atlassian.net/browse/FS-293
   */
  public static async matchCardLast4({
    ctx,
    inCardsSet,
    toUserID,
    orgID,
  }: {
    ctx: IContext;
    inCardsSet: Set<string>;
    orgID: string;
    toUserID: string;
  }): Promise<string | undefined> {
    if (inCardsSet.size > 0) {
      // We'll need to set this value for the Cards service calls; make sure we restore it later.
      const origOrgID = ctx.user.orgID;

      try {
        // satisfy cards service quirkiness
        ctx.user.orgID = orgID;

        const { items: cards } = await Card.search(ctx, {
          userIDs: [toUserID],
          orgID,
        });

        if (cards.length > 0) {
          for (const card of cards) {
            if (inCardsSet.has(card.last4!)) {
              ctx.logger.verbose("Found card:", { cardID: card.ID });
              return card.ID;
            }
          }
        }
      } catch (err) {
        ctx.logger.error("Failed to search for user's cards", {
          error: CIDError.exposeErrorProperties(err),
          orgID,
          userID: toUserID,
        });
      } finally {
        ctx.user.orgID = origOrgID;
      }
    }
    return undefined;
  }

  /**
   * Extracts the pennies amount from a spotnana Money object.
   */
  public static extractSpotnanaAmount(money?: Money): number {
    let amount = 0;
    if (money) {
      if (money.currencyCode == "USD") {
        ({ amount } = money);
      } else if (money.convertedCurrency == "USD" && money.convertedAmount) {
        amount = money.convertedAmount;
      }
    }
    return Math.round((amount ?? 0) * 100);
  }

  public static getTotalFare(fare: FareAmount): number {
    return (
      SpotnanaPnrHandler.extractSpotnanaAmount(fare?.base) +
      SpotnanaPnrHandler.extractSpotnanaAmount(fare?.tax)
    );
  }

  public static usesSharedPaymentCard(pnrInfo: Pnr | null | undefined): boolean {
    if (pnrInfo?.paymentInfos?.length) {
      for (const paymentInfo of pnrInfo.paymentInfos) {
        if (
          // Standard property
          paymentInfo?.access?.accessType == CreditCardAccessAccessTypeEnum.CENTRALISED ||
          // Deprecated property
          paymentInfo?.accessType == PaymentInfoAccessTypeEnum.CENTRALISED
        ) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Scans a Pnr for the most likely amount value to appear on a matching card transaction, along
   * with all other likely amounts to improve that signal.
   *
   * This works with both the entire booking (before splitting into individual records), as well as
   * the total for each post-split PNR.
   *
   * ATTENTION: this method is duplicated in cid-fake-data#Spotnana. Any changes must be copied there.
   * TODO: can we consolidate this into cid-tmcs?
   */
  public static getAllPossibleAmounts(
    pnrInfo: Pnr | null,
    ctx?: IContext,
  ): { amount: number; otherAmounts: number[] } {
    const otherAmounts = new Set<number>();
    let amount = 0;

    // Spotnana doesn't mix types in a single PNR, so this is safe as an else-if block
    // rather than trying to sum the totals of every single type-specific property.
    if (!_.isEmpty(pnrInfo?.pnrDetails?.airPnr)) {
      const airPnr = pnrInfo?.pnrDetails?.airPnr;

      // There is a good chance MasterCard will split the seat upcharges out into their own transaction(s)
      // so we need to account for them both as a total (in case we don't yet have ticketInfos) and per-ticket.
      let totalSeatCost = 0;
      const seatMap: Record<string, number> = {};
      for (const leg of _.get(pnrInfo, AirPNRDataMap.flightLegs, []) as FlightLeg[]) {
        for (const flight of leg?.flights || ([] as FlightInfo[])) {
          for (const seat of flight?.seats || ([] as FlightSeat[])) {
            const seatCost = SpotnanaPnrHandler.extractSpotnanaAmount(seat?.seatInfo?.amount);
            seatMap[`${leg.legId}.${flight?.flightId}`] = seatCost;
            totalSeatCost += seatCost;
          }
        }
      }

      // First, grab the total fare, along with an adjusted value in case there are per-seat charges
      // MasterCard would have split out to a separate transaction. We won't add these to the list
      // yet since they can be inaccurate. We'll use them if we can't find something better.
      const fareFromTotalFareInfo = _.get(pnrInfo, AirPNRDataMap.totalFareInfo, {}) as FareAmount;
      const fareFromTotalAmount = SpotnanaPnrHandler.getTotalFare(fareFromTotalFareInfo);

      // We don't always have ticket info, but it will be the most accurate values if we do.
      if (airPnr?.ticketInfos?.length && airPnr?.ticketInfos?.length > 0) {
        let ticketCost = 0;
        let seatCost = 0;
        for (const ticketInfo of airPnr.ticketInfos) {
          if (ticketInfo?.amount) {
            ticketCost += SpotnanaPnrHandler.getTotalFare(ticketInfo?.amount);
          }
          // Add up the cost for all of the seats fees for this ticket
          for (const coupon of ticketInfo?.flightCoupons || []) {
            // flightCoupons have a status
            seatCost += seatMap[`${coupon.legId}.${coupon.flightId}`] ?? 0;
          }
        }
        amount = ticketCost - seatCost;
        otherAmounts.add(ticketCost);
      }

      // If we couldn't get an amount from the ticket info, try to load from the paxInfos array,
      // which might have something more accurate than the grand total amount.
      if (amount == 0) {
        const numPax = airPnr?.paxInfos.length;
        // Get the first paxInfo value (see below)
        if (numPax) {
          // Unfortunately, the paxInfos array doesn't contain any info that we can use to
          // differentiate between passengers so there isn't much we can do if the ticket
          // prices vary ... so it won't help to check anything other than the first value.
          const fare = _.get(pnrInfo, AirPNRDataMap.farePerPaxFromPaxInfo, {}) as FareAmount;
          const fareFromPaxInfos = SpotnanaPnrHandler.getTotalFare(fare);
          if (numPax == 1 || (fareFromTotalAmount - totalSeatCost) / numPax == fareFromPaxInfos) {
            // Production data for this amount seems to already account for the seatCost,
            // so we don't need to subtract it here.
            amount = fareFromPaxInfos;
          } else if (fareFromTotalAmount / numPax == fareFromPaxInfos) {
            // This situation is probably not possible, but it's account for it, anyway,
            // and just in case add the seat-cost adjusted amount to the list.
            amount = fareFromPaxInfos;
            otherAmounts.add((fareFromTotalAmount - totalSeatCost) / numPax);
            // Let's make a note of it for future research, too
            if (ctx) {
              // Errors are disabled for fake data
              const errMsg = "Unexpected fareFromPaxInfos seems to include seat cost";
              const errData = {
                pnrId: pnrInfo?.pnrId,
                bookerRole: _.get(pnrInfo, AirPNRDataMap.bookerInfoRole) || "unknown booker role",
                numPax,
                totalSeatCost,
                fareFromPaxInfos,
                fareFromTotalAmount,
              };
              ctx.logger.warn(errMsg, errData);
              Trace.exception(new Error(errMsg), { extra: errData, level: "warning" });
            }
          } else {
            if (ctx) {
              // Errors are disabled for fake data
              const errMsg = "Unexpected total amount data based on paxInfos.length";
              const errData = {
                pnrId: pnrInfo?.pnrId,
                bookerRole: _.get(pnrInfo, AirPNRDataMap.bookerInfoRole) || "unknown booker role",
                numPax,
              };
              ctx.logger.warn(errMsg, errData);
              Trace.exception(new Error(errMsg), { extra: errData, level: "warning" });
            }
          }
        } else {
          if (ctx) {
            // Errors are disabled for fake data
            const errMsg = "airPNR with no ticketInfos or paxInfos";
            const errData = {
              pnrId: pnrInfo?.pnrId,
              bookerRole: _.get(pnrInfo, AirPNRDataMap.bookerInfoRole) || "unknown booker role",
            };
            ctx.logger.warn(errMsg, errData);
            Trace.exception(new Error(errMsg), { extra: errData, level: "warning" });
          }
        }
      }

      // Fall back to fareFromTotalAmount if we haven't found any better values.
      if (amount == 0) {
        amount = fareFromTotalAmount - totalSeatCost;
        otherAmounts.add(fareFromTotalAmount);
      }
    } else if (!_.isEmpty(pnrInfo?.pnrDetails?.hotelPnr)) {
      let total = 0;
      for (const roomInfo of pnrInfo?.pnrDetails.hotelPnr.reservationInfo?.roomInfos || []) {
        // base total seems to be SUM(dailyRoomRate) if multiple rates, or dailyRoomRate * days if single
        total += SpotnanaPnrHandler.extractSpotnanaAmount(roomInfo?.roomRateInfo?.totalRate?.base);
        // breakdown in totals, but seems to be ~ SUM(dailyTaxRate) or dailyTaxRate * days, but can be off by rounding
        total += SpotnanaPnrHandler.extractSpotnanaAmount(roomInfo?.roomRateInfo?.totalRate?.tax);
        for (const fee of roomInfo?.roomRateInfo?.totalRate?.roomFees || []) {
          total += SpotnanaPnrHandler.extractSpotnanaAmount(fee?.amount);
        }
      }
      amount = total;
    } else if (!_.isEmpty(pnrInfo?.pnrDetails?.railPnr)) {
      const total = SpotnanaPnrHandler.extractSpotnanaAmount(
        pnrInfo?.pnrDetails?.railPnr?.itineraryDetails?.rateInfo?.total,
      );
      otherAmounts.add(total);
    } else if (!_.isEmpty(pnrInfo?.pnrDetails?.carPnr)) {
      const rentalRates = _.get(
        pnrInfo,
        CarPNRDataMap.rentalRateArray,
        [],
      ) as CarRateDetails["carRateComponents"];
      const totalPrice = rentalRates?.find((r) => {
        return (
          r.componentType ===
          ComSpotnanaObtMasterModelsCarRateComponentComponentTypeEnum.APPROXIMATE_TOTAL_PRICE
        );
      });
      amount = SpotnanaPnrHandler.extractSpotnanaAmount(totalPrice?.amount);
    }

    // Add the amount to the list of "others" and then return everything.
    otherAmounts.add(amount);
    return {
      amount,
      otherAmounts: [...otherAmounts].sort(), // order doesn't really matter, but won't hurt.
    };
  }

  /** Some parts of IAirfareDetails are not available inside airPnr, but on pnrDetails */
  public static mapToAirfareDetails(pnr: Pnr): IAirfareDetails[] {
    const { airPnr } = pnr.pnrDetails;
    const lastLeg = airPnr?.itineraryInfo?.legs.at(-1);
    const lastLegLastFlight = lastLeg?.flights.at(-1);
    const finalDestinationCity = lastLegLastFlight?.flightInfo?.destination;
    const [issuingCarrier, issuingCarrierName] = SpotnanaPnrHandler.extractIssuingCarrier(pnr);

    const ticketNumber = _.get(
      airPnr,
      "ticketInfos[0].ticketNumber",
      _.get(airPnr, "serviceFee.ticketNumber", null),
    );

    const airfare: IAirfareDetails = {
      passengerName: `${_.get(
        pnr,
        "travelerDetails[0].travelerInfo.user.name.family1",
        null,
      )}, ${_.get(pnr, "travelerDetails[0].travelerInfo.user.name.given", null)}`,
      ticketNumber: ticketNumber ?? undefined,
      customerCode: undefined, // ???
      issuingCarrier: issuingCarrier || undefined,
      issuingCarrierName: issuingCarrierName || undefined,
      finalDestinationCity,
      issueDate: airPnr?.ticketInfos?.[0]?.issuedDateTime?.iso8601 || undefined,
      // Got these from Comdata Level2
      travelAgencyName: "SPOTNANA TECHNO",
      travelAgencyCode: "45526666",
      // This may include the sum of all fares of all passengers on an agent-booked trip w/ multiple passengers
      totalFare: Math.round(
        ((airPnr?.totalFareInfo.base.amount || 0) +
          (airPnr?.totalFareInfo?.tax?.amount || 0) +
          (pnr.serviceFee?.fare.base.amount || 0) +
          (pnr.serviceFee?.fare.tax.amount || 0)) *
          100,
      ),
      totalFees: 0, // ???
      totalTaxes: Math.round(
        ((airPnr?.totalFareInfo.tax.amount || 0) + (pnr.serviceFee?.fare.tax.amount || 0)) * 100,
      ),
    };

    const legs = airPnr?.itineraryInfo?.legs.flatMap((leg) => {
      const arrivalDateTimeObject = Time.parseDateTime(
        leg.flights.at(-1)?.flightInfo.arrivalDateTime.iso8601,
      );
      const departureDateTimeObject = Time.parseDateTime(
        leg.flights[0]?.flightInfo.departureDateTime.iso8601,
      );

      return leg.flights.map((flight) => {
        return {
          carrierCode: flight.flightInfo.operating.airlineCode,
          serviceClassCode: flight.flightInfo.bookingCode,
          arrivalDate: arrivalDateTimeObject?.toFormat("yyyy-MM-dd"),
          arrivalTime: arrivalDateTimeObject?.toFormat("HH:mm"),
          departureDate: departureDateTimeObject?.toFormat("yyyy-MM-dd"),
          departureTime: departureDateTimeObject?.toFormat("HH:mm"),
          originAirportCode: flight.flightInfo.origin,
          destinationAirportCode: flight.flightInfo.destination,
          flightNumber: flight.flightInfo.operating.num,
        };
      });
    });

    airfare.flightLegs = legs;
    return [airfare];
  }

  /**
   * Extract airline issuingCarrier information from a PNR
   */
  public static extractIssuingCarrier(
    pnr: Pnr,
  ): [issuingCarrierCode: string | null, issuingCarrierName: string | null] {
    const airPnr = pnr.pnrDetails?.airPnr;
    if (!airPnr) {
      return [null, null];
    }
    const issuingCarrierCode = [
      ..._.map(airPnr.ticketInfos ?? [], "validatingAirlineCode"),
      ..._.map(airPnr.itineraryInfo?.legs ?? [], "validatingAirline"),
    ].find((e) => !_.isEmpty(e));
    const issuingCarrierName = issuingCarrierCode
      ? TravelDataUtils.getAirlineNameByCode(issuingCarrierCode)
      : undefined;

    return [issuingCarrierCode ?? null, issuingCarrierName ?? null];
  }

  public static async getBooker(
    ctx: IContext,
    pnrInfo: Pnr,
    isMultiEntityEnabled: boolean,
  ): Promise<IUser | undefined> {
    // Nothing to match against (this really shouldn't happen)
    if (!pnrInfo.bookingHistory?.[0]?.bookerInfo) {
      return undefined;
    }

    // First, filter out all unwanted booking history entries
    const validRoles = new Set([BookerInfoRoleEnum.TRAVEL_MANAGER, BookerInfoRoleEnum.TRAVELER]);
    const possibleBookers = pnrInfo.bookingHistory
      .filter((h) => h?.bookerInfo?.role && validRoles.has(h?.bookerInfo?.role))
      .map((h) => h.bookerInfo);

    // If there were no valid booker entries (e.g. all AGENT or unknown), then we need to search
    // the list of travelers and make a best guess for which one paid for this booking.
    if (!possibleBookers) {
      if (!pnrInfo.travelerDetails) {
        return undefined;
      }

      const cardsSet = new Set(SpotnanaPnrHandler.getCardLast4(pnrInfo));
      if (cardsSet.size == 0) {
        ctx.logger.verbose("Booking with no payment cards");
        return undefined;
      }

      for (const details of pnrInfo.travelerDetails) {
        const travelerEmail = details?.travelerInfo?.user?.email;
        if (!travelerEmail) {
          continue;
        }

        try {
          // TODO: https://centerid.atlassian.net/browse/FS-293 Once we have the orgID from the PNR itself, we can
          //       filter against that here instead of relying on "does the traveler have a cardit card" (because
          //       it's ok if they don't)
          const traveler = await Users.findUserByLogin({
            ctx,
            userEmail: travelerEmail.toLowerCase(),
            isMultiEntityEnabled,
            orgID: ctx.user.orgID,
          });
          if (traveler) {
            // TODO FS-293 Remove this check because we will no longer need to identify the specific org here, and
            //      spender identification won't depend on first finding the booker.
            const cardID = await SpotnanaPnrHandler.matchCardLast4({
              ctx,
              inCardsSet: cardsSet,
              toUserID: traveler.ID,
              orgID: traveler.orgID,
            });
            // Traveler email and card matches
            if (cardID) {
              return traveler;
            }
          }
        } catch (err) {
          ctx.logger.error(`There's a problem finding traveler user ${travelerEmail}`, {
            error: CIDError.exposeErrorProperties(err),
          });
        }
      }
      return undefined;
    }

    // Look up booker's userID to add more data to match booking
    let foundBooker: IUser | undefined = undefined;

    // Iterate possible bookers and return the first one we find.
    for (const booker of possibleBookers) {
      if (!booker?.email) {
        continue;
      }
      foundBooker = await Users.findUserByLogin({
        ctx,
        userEmail: booker.email.toLowerCase(),
        isMultiEntityEnabled,
        orgID: ctx.user.orgID,
      });
      if (foundBooker) {
        if (booker.role == BookerInfoRoleEnum.TRAVEL_MANAGER) {
          ctx.logger.verbose("Found Travel Manager booked trip");
        }
        break;
      }
    }

    return foundBooker;
  }

  /**
   * Loop over traveler records from a PNR and return an IUser record for the first one we find that
   * exists in our system (if one exists).
   *
   * Be aware that this is ok to be undefined, e.g. guest traveler.
   */
  public static async getTraveler(
    ctx: IContext,
    pnrInfo: Pnr,
    spender?: IUser,
    isMultiEntityEnabled?: boolean,
  ): Promise<IUser | undefined> {
    for (const details of pnrInfo.travelerDetails ?? []) {
      const travelerEmail = details?.travelerInfo?.user?.email;
      if (!travelerEmail) {
        continue;
      }

      if (spender && travelerEmail === spender.emailAddress) {
        return spender;
      }
      try {
        const user = await Users.findUserByLogin({
          ctx,
          userEmail: travelerEmail.toLowerCase(),
          orgID: ctx.user.orgID,
          isMultiEntityEnabled: !!isMultiEntityEnabled,
        });
        if (user) {
          return user;
        }
      } catch (err) {
        ctx.logger.error(`There's a problem with finding that user ${travelerEmail}`, {
          error: CIDError.exposeErrorProperties(err),
        });
      }
    }
    return undefined;
  }

  /**
   * Extracts information about all non-agent booker records in the PNR so we can use it to
   * match against our own users and/or L2 traveler names.
   */
  public static getConsolidatedBookerInfo(pnrInfo: Pnr): TNormalizedBookerInfo[] {
    const bookerInfo: Record<string, TNormalizedBookerInfo> = {};

    for (const historyEntry of pnrInfo.bookingHistory || []) {
      const { bookerInfo: thisBooker } = historyEntry;
      if (!thisBooker?.email) {
        continue;
      }
      if (thisBooker.role == BookerInfoRoleEnum.AGENT) {
        continue;
      }

      const { email, role } = thisBooker;
      const name = thisBooker.name?.toLowerCase() || "";

      if (bookerInfo[email]) {
        if (name && !bookerInfo[email]!.names.includes(name)) {
          bookerInfo[email]?.names.push(name);
        }
        continue;
      }

      bookerInfo[email] = {
        names: name ? [name] : [],
        email,
        role,
      };
    }
    return Object.values(bookerInfo);
  }

  /**
   * Extracts information about all payment records in the PNR so we can use it to
   * match against our own users and/or L2 traveler names. This helps account for
   * times where a user's name might change (yes, we've seen at least one case of
   * someone's surname changing between start/end of the booking process).
   */
  public static getConsolidatedPaymentInfos(pnrInfo: Pnr): TNormalizedPaymentInfos[] {
    const paymentInfos: Record<string, TNormalizedPaymentInfos> = {};

    for (const entry of pnrInfo.paymentInfos || []) {
      const last4 = entry.card.number.slice(-4);
      if (last4?.length != 4) {
        continue;
      }

      let expirationYYMM = "";
      if (entry.card.expiry?.expiry) {
        expirationYYMM = entry.card.expiry.expiry.expiryYear.toString().slice(-2);
        expirationYYMM += entry.card.expiry.expiry.expiryMonth.toString().padStart(2, "0");
      } else if (entry.card.expiryMonth && entry.card.expiryYear) {
        expirationYYMM = entry.card.expiryYear.toString().slice(-2);
        expirationYYMM += entry.card.expiryMonth.toString().padStart(2, "0");
      } else {
        // Are we in the bad place?
        expirationYYMM = "";
      }

      // CreditCardAccessAccessTypeEnum and deprecated PaymentInfoAccessTypeEnum contain the same values
      const accessType = (entry.access?.accessType ||
        entry.accessType ||
        CreditCardAccessAccessTypeEnum.UNKNOWN_TYPE) as CreditCardAccessAccessTypeEnum;

      const cardName = entry.card.name?.toLowerCase() || ""; // might be a blank string!
      const cardLabel = entry.card.label?.toLowerCase();

      // Address lines are a mix of individual lines and longer newline-separated strings.
      // Let's just make everything into a single newline-separated string.
      // This data often contains indicators that a payment was e.g. a spotnana credit
      const addressLines = (entry.card.address?.addressLines || []).join("\n").toLowerCase();

      // We need something unique/hashable to avoid duplicate name entries. An object isn't.
      const paymentHash = JSON.stringify([cardName, last4, expirationYYMM]);

      if (paymentInfos[paymentHash]) {
        if (cardName && !paymentInfos[paymentHash]!.names.includes(cardName)) {
          paymentInfos[paymentHash]!.names.push(cardName);
        }
        if (cardLabel && !paymentInfos[paymentHash]!.labels.includes(cardLabel)) {
          paymentInfos[paymentHash]!.labels.push(cardLabel);
        }
        if (accessType && !paymentInfos[paymentHash]!.accessTypes.includes(accessType)) {
          paymentInfos[paymentHash]!.accessTypes.push(accessType);
        }
        if (addressLines && !paymentInfos[paymentHash]!.addressLines.includes(addressLines)) {
          paymentInfos[paymentHash]!.addressLines.push(addressLines);
        }
        if (entry.applicableTo?.length) {
          for (const applicableTo of entry.applicableTo) {
            if (!paymentInfos[paymentHash]!.applicableTo.includes(applicableTo)) {
              paymentInfos[paymentHash]!.applicableTo.push(applicableTo);
            }
          }
        }
        continue;
      }

      paymentInfos[paymentHash] = {
        names: cardName ? [cardName] : [],
        company: entry.card.company,
        last4,
        expirationYYMM,
        applicableTo: entry.applicableTo || [],
        addressLines: addressLines ? [addressLines] : [],
        labels: cardLabel ? [cardLabel] : [],
        accessTypes: [accessType],
      };
    }
    return Object.values(paymentInfos);
  }

  /**
   * Extracts information about all traveler records in the PNR so we can use it to
   * match against our own users and/or L2 traveler names.
   */
  public static getConsolidatedTravelerInfo(pnrInfo: Pnr): TNormalizedTravelerInfo[] {
    const travelerInfo: Record<string, TNormalizedTravelerInfo> = {};
    const seenNames = new Set<string>();
    for (const traveler of pnrInfo.travelerDetails || []) {
      const email = traveler.email || traveler.travelerInfo?.user?.email;
      if (!email) {
        continue;
      }
      // Account for the "unknown" suffix, which works better for us if it's undefined vs "NAME_SUFFIX_UNKNOWN"
      let suffix = traveler.name?.suffix || traveler.travelerInfo?.user?.name?.suffix;
      if (suffix == NameSuffixEnum.NAME_SUFFIX_UNKNOWN) {
        suffix = undefined;
      }
      // Note: Traveler under travelerInfo is marked as deprecated
      const name: TTravelerName = {
        family1:
          (traveler.name?.family1 || traveler.travelerInfo?.user?.name?.family1)?.toLowerCase() ||
          "",
        family2:
          (traveler.name?.family2 || traveler.travelerInfo?.user?.name?.family2)?.toLowerCase() ??
          "",
        given:
          (traveler.name?.given || traveler.travelerInfo?.user?.name?.given)?.toLowerCase() || "",
        middle:
          (traveler.name?.middle || traveler.travelerInfo?.user?.name?.middle)?.toLowerCase() || "",
        suffix: suffix?.toLowerCase() || "",
        preferred:
          (
            traveler.name?.preferred || traveler.travelerInfo?.user?.name?.preferred
          )?.toLowerCase() || "",
      };
      // We need something unique/hashable to avoid duplicate name entries. An object isn't.
      const nameHash = JSON.stringify([
        name.family1,
        name.family2,
        name.given,
        name.middle,
        name.suffix,
        name.preferred,
      ]);

      if (travelerInfo[email]) {
        if (!seenNames.has(nameHash)) {
          travelerInfo[email]!.names.push(name);
        }
        continue;
      }
      travelerInfo[email] = {
        email,
        names: [name],
      };
      seenNames.add(nameHash);
    }
    return Object.values(travelerInfo);
  }
}
