import { round } from "lodash";
import { DateTime } from "luxon";

import {
  Airports,
  CarRentalClassMapper,
  type IExpenseSummary,
  type ILevel2Airfare,
  type ILevel2Data,
  type ILevel2Flight,
  type ILevel2ForEx,
  type ILevel2Hotel,
  type ILevel2Rail,
  type ILevel2Rental,
  type RentalRateIndicator,
} from "@core/center-sdk";
import { Time } from "@core/common";

import type { CIDFaker } from ".";

export class Level2Data {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  public expenseSummary = ({
    minAmount: _minAmount,
  }: {
    minAmount?: number;
  } = {}): IExpenseSummary & { ID: string } => {
    const quantity = this.fake.number.int({ min: 1, max: 3 });
    const minAmount = _minAmount ? Math.ceil(_minAmount / quantity) : 1;
    const maxAmount = Math.max(minAmount + 1, 10000);
    const perEachPrice = this.fake.number.int({
      min: minAmount ? Math.ceil(minAmount / quantity) : 1,
      max: maxAmount,
    });
    const amountDue = perEachPrice * quantity;
    const dates = [
      this.fake.cid.comdataTime(this.fake.date.recent({ days: 2 })),
      this.fake.cid.comdataTime(this.fake.date.recent({ days: 2 })),
    ].sort();
    return {
      ID: this.fake.cid.ID(),
      controlNumber: this.fake.number.int({ min: 0, max: 999999 }),
      cardToken: this.fake.string.alphanumeric(7).toUpperCase(),
      env: "dev",
      userID: this.fake.cid.ID(),
      orgID: this.fake.cid.ID(),
      last4: this.fake.finance.creditCardNumber("mastercard").slice(-4),
      firstName: this.fake.person.firstName(),
      lastName: this.fake.person.lastName(),
      idMatchNumber: this.fake.string.alphanumeric(10).toUpperCase(),
      internalTransactionNumber: this.fake.string.alphanumeric(9).toUpperCase(),
      approvalCode: this.fake.number.int({ min: 0, max: 999999 }),
      transactionDateTime: dates[0] ?? "",
      postedDateTime: dates[1] ?? "",
      merchant: this.fake.company.name(),
      location: `${this.fake.location.city()}, ${this.fake.location.state({
        abbreviated: true,
      })}`,
      type: "Debit", // all expenses are currently debit, so don't even bother randomizing for 'Credit'
      amountDue,
      product: [
        {
          description: this.fake.lorem.sentence(),
          quantity,
          unitOfMeasure: "", // TODO: figure out what this value should be
          price: perEachPrice,
          total: perEachPrice * quantity,
          goodsOrServices: this.fake.helpers.arrayElement(["Goods", "Services"]),
        },
      ],
      level2Data: this.level2data(amountDue),
    };
  };

  public level2data = (amount?: number): ILevel2Data => {
    switch (this.fake.number.int({ min: 1, max: 5 })) {
      case 1:
        return this.forex(amount);
      case 2:
        return this.airfare();
      case 3:
        return this.hotel();
      case 4:
        return this.rail();
      case 5:
        return this.rental();
    }
    throw new Error("HTTP 720 Unpossible. Exists to keep typescript happy");
  };

  public forex = (amount?: number): ILevel2Data => {
    return {
      forex: [this.rawForex(amount)],
    };
  };

  public airfare = (
    num = 1 /* TODO optional properties to control shape of data */,
  ): ILevel2Data => {
    return {
      airfare: [...Array.from({ length: num })].map(this.rawAirfare),
    };
  };

  public hotel = (num = 1 /* TODO optional properties to control shape of data */): ILevel2Data => {
    return {
      hotel: [...Array.from({ length: num })].map(this.rawHotel),
    };
  };

  public rail = (num = 1 /* TODO optional properties to control shape of data */): ILevel2Data => {
    return {
      rail: [...Array.from({ length: num })].map(this.rawRail),
    };
  };

  public rental = (
    num = 1 /* TODO optional properties to control shape of data */,
  ): ILevel2Data => {
    return {
      rental: [...Array.from({ length: num })].map(this.rawRental),
    };
  };

  public rawForex = (_amount?: number): ILevel2ForEx => {
    let amount =
      _amount === null || _amount === undefined
        ? this.fake.number.int({ min: 2, max: 10000 })
        : _amount;
    amount = amount || 0; // work around false positive "TS2532 Object is possibly undefined" errors below
    const foreignAmount = this.fake.number.int({ min: 1, max: 10000 });
    const crossBorderFee = this.fake.number.int({
      min: 0,
      max: round(amount / 2),
    });
    const exchangeRate = (amount - crossBorderFee) / foreignAmount;
    return {
      foreignCurrencyCode: this.fake.finance.currencyCode(),
      billingCurrencyCode: "USD", // hard-code USD for now
      crossBorderFee,
      exchangeRate,
      foreignAmount,
      postedAmount: amount,
    };
  };

  public rawAirfare = (/* TODO optional properties to control shape of data */): ILevel2Airfare => {
    const airline = this.fake.travel.airline(true);
    const airfare: ILevel2Airfare = {
      passengerName:
        `${this.fake.person.lastName()}/${this.fake.person.firstName()}`.toLocaleUpperCase(),
      ticketNumber: this.fake.helpers.replaceSymbols(
        "#".repeat(this.fake.number.int({ min: 13, max: 14 })),
      ),
      customerCode: this.fake.string
        .alphanumeric(this.fake.number.int({ min: 6, max: 10 }))
        .toUpperCase(),
      finalDestinationCity: this.fake.location.city(),
      flightLegs: [], // to be filled in below
      issuingCarrier: airline.carrierCode || undefined,
      issueDate: Time.normalizeDate(this.fake.date.recent().toISOString())!,
      travelAgencyCode: this.fake.helpers.replaceSymbols(
        "#".repeat(this.fake.number.int({ min: 3, max: 8 })),
      ),
      travelAgencyName: this.fake.company.name().toLocaleUpperCase(),
      totalFare: this.fake.number.int({ min: -100000, max: 100000 }),
      totalFees: this.fake.number.int({ min: 0, max: 10000 }), // our data seems to show these are always 0
      totalTaxes: this.fake.number.int({ min: 0, max: 10000 }), // our data seems to show these are always 0
    };
    for (let j = this.fake.number.int({ min: 1, max: 4 }); j > 0; j--) {
      airfare.flightLegs?.push(
        this.flightLeg({
          carrierCode: airline.carrierCode || undefined,
        }),
      );
    }
    return airfare;
  };

  public rawHotel = (/* TODO optional properties to control shape of data */): ILevel2Hotel => {
    const dates = [
      this.fake.date.soon({ days: this.fake.number.int({ min: 1, max: 40 }) }).toISOString(),
      this.fake.date.soon({ days: this.fake.number.int({ min: 1, max: 40 }) }).toISOString(),
    ].sort();
    return {
      folioName: this.fake.string
        .alphanumeric(this.fake.number.int({ min: 6, max: 10 }))
        .toUpperCase(),
      arrivalDate: dates[0],
      departureDate: dates[1],

      customerServiceNumber: "##########".replace(/#+/g, (m) => this.fake.string.numeric(m.length)), // comdata format isn't in faker's list
      propertyPhoneNumber: "##########".replace(/#+/g, (m) => this.fake.string.numeric(m.length)),
      roomRate: this.fake.number.float(),
      roomTax: this.fake.number.float(),
    };
  };

  public rawRail = (/* TODO optional properties to control shape of data */): ILevel2Rail => {
    return {
      passengerName:
        `${this.fake.person.lastName()}/${this.fake.person.firstName()}`.toLocaleUpperCase(),
      ticketNumber: this.fake.helpers.replaceSymbols(
        "#".repeat(this.fake.number.int({ min: 13, max: 14 })),
      ),
      destinationStation: this.fake.location.city(),
      travelAgencyCode: this.fake.helpers.replaceSymbols(
        "#".repeat(this.fake.number.int({ min: 3, max: 8 })),
      ),
      travelAgencyName: this.fake.company.name().toLocaleUpperCase(),
      travelDate: DateTime.fromJSDate(this.fake.date.soon()).toFormat("yyyy-MM-dd"),
      originStation: this.fake.location.city(),
      numberOfAdults: this.fake.number.int({ min: 0, max: 5 }),
      numberOfChildren: this.fake.number.int({ min: 0, max: 5 }),
      fare: this.fake.number.int({ min: 0, max: 100000 }),
      // No examples yet of these values, so leave them blank for now.
      // serviceClass?: string;
      // serviceProvider?: string;
    };
  };

  public rawRental = (/* TODO optional properties to control shape of data */): ILevel2Rental => {
    const dates = [
      DateTime.fromJSDate(this.fake.date.soon()).toFormat("yyyy-MM-dd"),
      DateTime.fromJSDate(this.fake.date.soon()).toFormat("yyyy-MM-dd"),
    ].sort();
    return {
      checkoutDate: dates[0],
      rentalAgreementNumber: this.fake.string
        .alphanumeric({ length: { min: 6, max: 9 } })
        .toUpperCase(),
      customerServiceNumber: "##########".replace(/#+/g, (m) => this.fake.string.numeric(m.length)),
      rentalLocationCity: this.fake.location.city(),
      rentalLocationState: this.fake.location.state({ abbreviated: true }),
      rentalLocationCountry: this.fake.location.country(),
      rentalLocationID: this.fake.location.city(), // Agency code, phone #, or address abbreviation used to identify the auto rental
      rentalClassID: this.rentalClassID(),
      rentalRateIndicator: this.fake.helpers.arrayElement([
        "D",
        "W",
        "M",
        "U",
        "",
        undefined,
      ]) as RentalRateIndicator,
      rentalRate: this.fake.number.int({ min: -100000, max: 100000 }),
      renterName:
        `${this.fake.person.firstName()} ${this.fake.person.lastName()}`.toLocaleUpperCase(),
      // programCode?: string; // missing from live data? let's leave it out for now
      returnCity: this.fake.location.city(),
      returnState: this.fake.location.state({ abbreviated: true }),
      returnCountry: this.fake.location.country(),
      returnDate: dates[1],
      returnLocationID: this.fake.location.city(),
      totalMiles: this.fake.number.int({ min: 0, max: 500 }),
      // Additional values are normally added in the travel-data service.
      // We're excluding them from the fake data for now so, but they will
      // likely be added in later as a conditional add-on.
      //
      // rentalClassName?: string;
    };
  };

  public rentalClassID = (national?: boolean): string => {
    // Return one of National's id values?
    if (national || (national !== false && this.fake.datatype.boolean())) {
      return this.fake.helpers.arrayElement(Object.keys(CarRentalClassMapper.matrixNational));
    }
    // Otherwise, build/return an ACRISS id.
    const acriss = CarRentalClassMapper.matrixACRISS;
    let id = this.fake.helpers.arrayElement(Object.keys(acriss.category ?? {}));
    if (this.fake.datatype.boolean()) {
      return id;
    }
    id += this.fake.helpers.arrayElement(Object.keys(acriss.type ?? {}));
    if (this.fake.datatype.boolean()) {
      return id;
    }
    id += this.fake.helpers.arrayElement(Object.keys(acriss.transAndDrive ?? {}));
    if (this.fake.datatype.boolean()) {
      return id;
    }
    return id + this.fake.helpers.arrayElement(Object.keys(acriss.fuelAndAC ?? {}));
  };

  public flightLeg = (leg?: Partial<ILevel2Flight>): ILevel2Flight => {
    return {
      carrierCode: leg?.carrierCode || undefined,
      serviceClassCode:
        leg?.serviceClassCode ??
        this.fake.string.alpha({
          length: { min: 1, max: 2 },
          casing: "upper",
        }),
      travelDate:
        leg?.travelDate ?? DateTime.fromJSDate(this.fake.date.soon()).toFormat("yyyy-MM-dd"),
      arrivalTime:
        leg?.arrivalTime ?? DateTime.fromJSDate(this.fake.date.anytime()).toFormat("HH:mm:ss"),
      departureTime:
        leg?.departureTime ?? DateTime.fromJSDate(this.fake.date.anytime()).toFormat("HH:mm:ss"),
      originAirportCode:
        leg?.originAirportCode ?? this.fake.helpers.arrayElement(Airports.getAll()).code,
      destinationAirportCode:
        leg?.destinationAirportCode ?? this.fake.helpers.arrayElement(Airports.getAll()).code,
      flightNumber:
        leg?.flightNumber ??
        this.fake.helpers.replaceSymbols("#".repeat(this.fake.number.int({ min: 2, max: 3 }))),
      fare: leg?.fare ?? this.fake.number.int({ min: 0, max: 100000 }), // always seems to be zero in the real data
      fee: leg?.fee ?? this.fake.number.int({ min: 0, max: 100 }), // always seems to be zero in the real data
      fareBasisCode:
        leg?.fareBasisCode ??
        this.fake.string.alphanumeric(this.fake.number.int({ min: 1, max: 8 })).toUpperCase(),
      stopOverCode: leg?.stopOverCode ?? this.fake.helpers.arrayElement(["O", "X"]),
    };
  };
}
