import _ from "lodash";

import {
  Airlines,
  Airports,
  BookingType,
  Countries,
  EntityType,
  getBookingType,
  TMCName,
  TravelDataUtils,
  type IAirfareBooking,
  type IAirfareDetails,
  type IAirline,
  type IAirport,
  type IBooking,
  type ICountry,
  type IGroupEvent,
  type IHotelBooking,
  type ILastSyncDateTime,
  type ILevel2Flight,
  type IRailBooking,
  type ITrip,
  type IVehicleBooking,
} from "@core/center-sdk";

import type { CIDFaker } from ".";
import { Spotnana } from "./Spotnana";

export class Travel {
  private readonly fake: CIDFaker;
  public spotnana: Spotnana;

  constructor(fake: CIDFaker) {
    this.fake = fake;
    this.spotnana = new Spotnana(fake);
  }

  /**
   * @param level2CarrierCode If true (default) will only return airlines valid for level2 data
   */
  public airline = (level2CarrierCode = true): IAirline => {
    let airlines = Airlines.getAll();
    if (level2CarrierCode) {
      const seenMccMap = new Map<string, IAirline>();
      airlines = airlines.filter((airline) => {
        if (!airline.mcc || seenMccMap.has(airline.mcc)) {
          return false;
        }
        // Skip the generic 'Air Carriers' MCC
        if (airline.mcc == "4511") {
          return false;
        }
        // Skip railways that have airline carrier codes
        if (
          ["amtrak", "accesrail and partner railways"].includes(airline.airlineName.toLowerCase())
        ) {
          return false;
        }
        // Skip those values which won't resolve as airlines for our tests (bad data in airlines.json)
        if (getBookingType(airline.mcc) !== BookingType.airfare) {
          return false;
        }
        const airlineMerchant = TravelDataUtils.getAirlineNameByMerchantCategoryCode(airline.mcc);
        if (!airlineMerchant.airlineName) {
          return false;
        }
        // Made it past the filters!
        seenMccMap.set(airline.mcc, airline);
        return true;
      });
    }
    const airline = this.fake.helpers.arrayElement(airlines);
    // acx data doesn't include the trailing asterisk ("controlled duplicate")
    // so let's strip that off by default.
    if (level2CarrierCode && !!airline.carrierCode) {
      airline.carrierCode = airline.carrierCode.replace(/\*$/, "");
    }
    return airline;
  };

  public airport = (): IAirport => {
    return this.fake.helpers.arrayElement(Airports.getAll());
  };

  public country = (): ICountry => {
    return this.fake.helpers.arrayElement(Countries.getAll());
  };

  private booking = (orgID?: string): IBooking => {
    // It would be nice to pass in the type so it can be set here,
    // but that results in an incompatible type error because of
    // https://github.com/microsoft/TypeScript/issues/10570
    const dates = [this.fake.date.recent(), this.fake.date.recent()].sort();
    return {
      ID: this.fake.cid.ID(),
      orgID: orgID || this.fake.cid.ID(),
      // Let's leave these commented out for now. It's more likely that whoever
      // is using the test data already has values for them, or wants them blank.
      // userID?: string;
      // expenseID?: string;
      // tripID?: string;
      createdDateTime: dates[0]?.toISOString(),
      updatedDateTime: dates[1]?.toISOString(),
    } as IBooking; // force to IBooking because of missing 'type' property
  };

  public hotelBooking = (_numEntries?: number): IHotelBooking => {
    const numEntries =
      !_numEntries || _numEntries < 0 ? this.fake.number.int({ min: 1, max: 3 }) : _numEntries;

    const booking: IHotelBooking = {
      ...this.booking(),
      type: BookingType.hotel,
      hotel: [],
    };
    for (let i = 0; i < numEntries; i++) {
      booking.hotel.push({
        ...this.fake.level2data.rawHotel(),
        // TODO: In the future, additional values will be added in the travel-data service.
      });
    }
    return booking;
  };

  public airfareBooking = (_numEntries?: number): IAirfareBooking => {
    const numEntries =
      !_numEntries || _numEntries < 0 ? this.fake.number.int({ min: 1, max: 3 }) : _numEntries;
    const booking: IAirfareBooking = {
      ...this.booking(),
      type: BookingType.airfare,
      airfare: [],
    };
    for (let i = numEntries; i > 0; i--) {
      const rawAirfare = this.fake.level2data.rawAirfare();
      const airfare: IAirfareDetails = {
        ...rawAirfare,
        flightLegs: [], // re-initialize to empty (to be added below)
        // Additional values are normally added in the travel-data service.
        // We're excluding them from the fake data for now so, but they will
        // likely be added in later as a conditional add-on.
        //
        // issuingCarrierName: airline.airlineName,
      };
      rawAirfare.flightLegs?.forEach((flightLeg: ILevel2Flight) => {
        airfare.flightLegs?.push({
          ..._.omit(flightLeg, ["travelDate"]),
          departureDate: flightLeg.travelDate,
          // Additional values are normally added in the travel-data service.
          // We're excluding them from the fake data for now so, but they will
          // likely be added in later as a conditional add-on.
          //
          // destinationAirportName: destAirport.name,
          // destinationAirportCountry?: string,
          // originAirportName: originAirport.name,
          // originAirportCountry?: string;
          // airlineName?: string;
          // flightDuration?: string; // ISO 8601 "PT2H5M"
          // serviceClassName?: string;
        });
      });

      booking.airfare.push(airfare);
    }
    return booking;
  };

  public railBooking = (_numEntries?: number): IRailBooking => {
    const numEntries =
      !_numEntries || _numEntries < 0 ? this.fake.number.int({ min: 1, max: 3 }) : _numEntries;
    const booking: IRailBooking = {
      ...this.booking(),
      type: BookingType.rail,
      rail: [],
    };
    for (let i = 0; i < numEntries; i++) {
      const rawRail = this.fake.level2data.rawRail();
      booking.rail.push({
        ..._.omit(rawRail, ["travelDate"]),
        departureDate: rawRail.travelDate,
        // TODO: In the future, additional values will be added in the travel-data service.
      });
    }
    return booking;
  };

  public vehicleBooking = (_numEntries?: number): IVehicleBooking => {
    const numEntries =
      !_numEntries || _numEntries < 0 ? this.fake.number.int({ min: 1, max: 3 }) : _numEntries;
    const booking: IVehicleBooking = {
      ...this.booking(),
      type: BookingType.vehicleRental,
      vehicleRental: [],
    };
    for (let i = 0; i < numEntries; i++) {
      booking.vehicleRental.push({
        ...this.fake.level2data.rawRental(),
        // Additional values are normally added in the travel-data service.
        // We're excluding them from the fake data for now so, but they will
        // likely be added in later as a conditional add-on.
        //
        // rentalClassName?: string;
      });
    }
    return booking;
  };

  public trip = (userID?: string): ITrip => {
    // sort numerically, otherwise it will sort by local date string which starts with day of week, Mon, Tue etc.
    const tripDates = [
      this.fake.date.soon({ days: this.fake.number.int({ min: 1, max: 40 }) }),
      this.fake.date.soon({ days: this.fake.number.int({ min: 1, max: 40 }) }),
    ].sort((a, b) => Number(a) - Number(b));
    const dates = [this.fake.date.recent(), this.fake.date.recent()].sort(
      (a, b) => Number(a) - Number(b),
    );

    const trip: ITrip = {
      ID: this.fake.cid.ID(),
      orgID: this.fake.cid.ID(),
      name: this.fake.company.buzzVerb(),
      description: this.fake.lorem.sentence(),
      startDateTime: tripDates[0]?.toISOString() ?? "",
      endDateTime: tripDates[1]?.toISOString() ?? "",
      // Leave this off (for now) and let the caller add it if the test needs it.
      userID: userID || this.fake.cid.ID(),
      groupEventID: this.fake.cid.ID(),
      isAutoCreated: this.fake.datatype.boolean(),
      expenseFields: [], // to be filled in later
      createdDateTime: dates[0]?.toISOString(),
      updatedDateTime: dates[1]?.toISOString(),
    };

    return trip;
  };

  public groupEvent = (
    userID?: string,
    pastEvent: boolean = this.fake.datatype.boolean(),
    publicEvent: boolean = this.fake.datatype.boolean(),
  ): IGroupEvent => {
    const groupEventDates = [
      this.fake.date.recent({
        days: this.fake.number.int({ min: 1, max: 40 }),
      }),
      this.fake.date.soon({ days: this.fake.number.int({ min: 1, max: 40 }) }),
      this.fake.date.soon({ days: this.fake.number.int({ min: 1, max: 40 }) }),
    ].sort((a, b) => {
      return (a as any) - (b as any);
    });
    const dates = [this.fake.date.recent(), this.fake.date.recent()].sort();
    const numSharedUsers = this.fake.number.int({ min: 1, max: 4 });
    const users: string[] = [];
    for (let i = 0; i < numSharedUsers; i++) {
      users.push(this.fake.cid.ID());
    }
    const groupEvent: IGroupEvent = {
      ID: this.fake.cid.ID(),
      orgID: this.fake.cid.ID(),
      name: this.fake.company.buzzVerb(),
      type: this.fake.helpers.arrayElement(["sales", "conference", "training"]),
      creatorUserID: userID || this.fake.cid.ID(),
      public: publicEvent,
      sharedWithUsers: publicEvent ? [] : users,
      startDateTime: pastEvent
        ? groupEventDates[0]?.toISOString()
        : groupEventDates[1]?.toISOString(),
      endDateTime: groupEventDates[2]?.toISOString(),
      createdDateTime: dates[0]?.toISOString(),
      updatedDateTime: dates[1]?.toISOString(),
    };
    return groupEvent;
  };

  public lastSyncDateTime = (userID?: string): ILastSyncDateTime => {
    const record: ILastSyncDateTime = {
      ID: this.fake.cid.ID(),
      orgID: this.fake.cid.ID(),
      tmcName: this.fake.helpers.arrayElement(Object.values(TMCName)),
      entityType: this.fake.helpers.arrayElement(Object.values(EntityType)),
      lastSyncDateTime: this.fake.date
        .recent({ days: this.fake.number.int({ min: 1, max: 40 }) })
        .toISOString(),
    };

    return record;
  };

  public getNotificationPreferences = (email) => ({
    preferences: [
      {
        notificationType: "FLIGHT_NOTIFICATION",
        emailPreference: {
          enabled: true,
          ccEmails: [email],
        },
      },
      {
        notificationType: "BOOKING_NOTIFICATION",
        emailPreference: {
          enabled: true,
          ccEmails: [email],
        },
      },
    ],
  });

  public getLoyaltyPrograms = () => [
    {
      appliedTo: [],
      id: "2323223",
      issuedBy: "AR",
      type: "AIR",
      name: "Aerolíneas Argentinas",
    },
    {
      appliedTo: [],
      id: "123456",
      issuedBy: "HY",
      type: "HOTEL",
      name: "World of Hyatt",
    },
  ];

  public getAirLoyaltyPrograms = () => [
    {
      ID: "B6",
      name: "JetBlue Airways",
    },
    {
      ID: "A3",
      name: "Aegean Airlines",
    },
    {
      ID: "SU",
      name: "Aeroflot Russian Airlines",
    },
    {
      ID: "AR",
      name: "Aerolíneas Argentinas",
    },
  ];

  public getHotelLoyaltyPrograms = () => [
    {
      ID: "RT",
      name: "Accor Live Limitless",
    },
    {
      ID: "FH",
      name: "Fiesta Rewards",
    },
    {
      ID: "6C",
      name: "IHG One Rewards",
    },
    {
      ID: "HY",
      name: "World of Hyatt",
    },
  ];
}
