import _ from "lodash";
import { DateTime } from "luxon";

import { CardBehavior, CardFormat, CardProgramType, CardStatus, type ICard } from "@core/cards-sdk";
import {
  BookingType,
  CarPNRDataMap,
  CarRentalClassMapper,
  CommonPNRProperties,
  HotelPNRDataMap,
  TravelDataUtils,
  type IExpense,
  type IExpenseSummary,
  type IFlightDetails,
  type ILevel2Airfare,
  type ILevel2Hotel,
  type ILevel2Rental,
  type IVehicleDetails,
} from "@core/center-sdk";
import { Time } from "@core/common";
import { MCCGroups } from "@core/merchants-sdk";
import {
  AirPolicyAssessmentTypeEnum,
  AirTicketStatusEnum,
  AirTravelerTypePaxInfosTravelerTypeEnum,
  AirUpaCategoriesEnum,
  BedInfoBedTypeEnum,
  BookerInfoRoleEnum,
  BookingInfoStatusEnum,
  CardAccessEntityCentralCardAccessLevelEnum,
  CardCompanyEnum,
  CarDetailsCarSpecCodeEnum,
  CarDetailsCarTransmissionEnum,
  CardTypeEnum,
  CarLocationDetailsCounterLocationEnum,
  CarRateDetailsFareTypeEnum,
  CarRateDetailsRateTypeEnum,
  CarRateDetailsRefundableEnum,
  ComSpotnanaObtMasterModelsAirFlightCouponStatusEnum,
  ComSpotnanaObtMasterModelsCarRateComponentComponentTypeEnum,
  CreditCardAccessAccessTypeEnum,
  FlightDetailsFlightCabinEnum,
  FlightDetailsFlightStatusEnum,
  FlightDetailsMealsEnum,
  HotelAmenityHotelAmenityTypeEnum,
  HotelCancellationPolicyRefundableEnum,
  HotelImageSetCategoryEnum,
  HotelRoomMealsMealTypeEnum,
  HotelRoomRoomTypeEnum,
  PaymentInfoAccessTypeEnum,
  PaymentInfoApplicableToEnum,
  PhoneNumberCountryCodeSourceEnum,
  PhoneNumberTypeEnum,
  PnrBookingStatusEnum,
  PnrTravelerInfoPersonaEnum,
  RoomAmenitiyRoomAmenityTypeEnum,
  RoomFeeFeeTypeEnum,
  RoomRateInfoRateSourceEnum,
  RoomRateInfoRateTypeEnum,
  SeatInfoFlightSeatStatusEnum,
  ServiceFeeStatusEnum,
  SpotnanaPnrHandler,
  TravelerPersonaEnum,
  TravelerTierEnum,
  TripDetailsResponseTripStatusEnum,
  UserBasicInfoPersonaEnum,
  UserBasicInfoTierEnum,
  UserGenderEnum,
  UserTitleEnum,
  ValueSeatEnum,
  type AirPnr,
  type AirUpa,
  type BasicTripInfo,
  type CarLocationDetails,
  type CarPnr,
  type CarRateDetails,
  type CarVendor,
  type ComSpotnanaObtMasterModelsAirAmenity,
  type ComSpotnanaObtMasterModelsAirUta,
  type ComSpotnanaObtMasterModelsPnrDetails,
  type FlightDetails,
  type HotelAmenity,
  type HotelImageSet,
  type HotelPnr,
  type Image,
  type ImageGroup,
  type Money,
  type Office,
  type PaymentInfo,
  type Pnr,
  type PostalAddress,
  type RoomAmenitiy,
  type TripDetailsResponse,
} from "@core/tmcs";

import type { CIDFaker } from ".";

/** Corresponds to the different Pnr keys of ComSpotnanaObtMasterModelsPnrDetails */
type PnrType = "air" | "car" | "hotel"; // TODO add remaining types: |'rail'|'misc'|'limo';

export type AcceptableMonth = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type PnrOverride = {
  [key: string]: any;
  // augments missing values from `amounts`
  amount?: number;
  amounts?: number[];
  bookerEmail?: string;
  bookerFirstName?: string;
  bookerLastName?: string;
  cardExpiryMonth?: AcceptableMonth;
  cardExpiryYear?: number;
  cardLast4?: string;
  legalEntityID?: string;
  managerEmail?: string;
  managerUserID?: string;
  merchantName?: string;
  organizationID?: string;
  pnrID?: string;
  ticketNumber?: string;
  tripDescription?: string;
  tripID?: string;
  tripName?: string;
  tripStatus?: TripDetailsResponse["tripStatus"];
  types?: PnrType[];
  userEmail?: string;
  userFirstName?: string;
  userGender?: UserGenderEnum;
  userID?: string;
  userLastName?: string;
  usesSharedPaymentCard?: boolean;
};

export class Spotnana {
  private readonly fake: CIDFaker;

  constructor(fake: CIDFaker) {
    this.fake = fake;
  }

  private image = (imageSize: number): Image => {
    const size = imageSize < 1 ? 0 : Math.floor(imageSize);
    return {
      // data: [],
      dimensions: {
        height: size,
        width: size,
      },
      url: size ? this.fake.internet.url() : "",
    };
  };

  private imageGroup = (): ImageGroup[] => {
    return [
      {
        caption: this.fake.lorem.sentence(),
        images: [this.image(150), this.image(350), this.image(450)],
      },
    ];
  };

  private money = (_amount?: number, currencyCode = "USD"): Money => {
    let amount = _amount ?? Number.parseFloat(this.fake.finance.amount({ min: 0, max: 1000 }));
    let normalizedCurrencyCode = currencyCode;
    // Spotnana seems to do this with zero values, so we do, too.
    if (amount <= 0) {
      amount = 0;
      normalizedCurrencyCode = "";
    }
    return {
      amount,
      currencyCode: normalizedCurrencyCode,
      // Yes, these just duplicate the amount if it's the same currency
      convertedAmount: amount,
      convertedCurrency: normalizedCurrencyCode,
      // otherCoinage?: ComSpotnanaObtMasterModelsMoneyOtherCoinage[];
    };
  };

  private address = (): PostalAddress => {
    const state = this.fake.location.state({ abbreviated: true });
    const city = this.fake.location.city();
    return {
      addressLines: [this.fake.location.streetAddress()],
      administrativeArea: state,
      locality: city,
      postalCode: this.fake.location.zipCode({ state }),
      regionCode: "US",
    };
  };

  private office = (_legalEntityID?: string): Office => {
    const address = this.address();
    return {
      address,
      id: {
        id: this.fake.string.uuid(),
      },
      name: `${address.locality} Office`,
    };
  };

  private upaCategories = (numEntries?: number): AirUpa["categories"] => {
    const createNumEntries =
      !numEntries || numEntries < 0 ? this.fake.number.int({ min: 1, max: 3 }) : numEntries;
    const allCategories: AirUpa["categories"] = Object.values(AirUpaCategoriesEnum);
    return this.fake.helpers.arrayElements(allCategories, createNumEntries);
  };

  private flightCabin = (): FlightDetails["flightCabin"] => {
    return this.fake.helpers.arrayElement([
      FlightDetailsFlightCabinEnum.UNKNOWN_CABIN,
      FlightDetailsFlightCabinEnum.ECONOMY,
      FlightDetailsFlightCabinEnum.PREMIUM_ECONOMY,
      FlightDetailsFlightCabinEnum.BUSINESS,
      FlightDetailsFlightCabinEnum.FIRST,
    ]);
  };

  private upas = (numEntries?: number): AirUpa[] => {
    const createNumEntries =
      !numEntries || numEntries < 0 ? this.fake.number.int({ min: 1, max: 4 }) : numEntries;
    const upas: AirUpa[] = [];
    for (let i = 0; i < createNumEntries; i++) {
      const description = this.fake.commerce.productDescription();
      upas.push({
        headline: this.fake.commerce.productName(),
        upaDescription: description,
        smallIconUrl: this.fake.internet.url(),
        largeIconUrl: this.fake.internet.url(),
        externalDetailsUrl: this.fake.internet.url(),
        categories: this.upaCategories(),
        photo: this.imageGroup(),
        video: [],
        tour: [],
      });
    }
    return upas;
  };

  private utas = (): ComSpotnanaObtMasterModelsAirUta[] => {
    return [
      {
        seatSelectionPolicy: {
          summary: {
            headline: "",
            summaryDescription: "Select seat anytime",
          },
          assessmentType: AirPolicyAssessmentTypeEnum.NEUTRAL,
          fee: this.money(0),
          value: {
            seat: ValueSeatEnum.UNKNOWN,
          },
        },
      },
      {
        baggage: {
          personalItems: [],
        },
      },
      {
        cancellationPolicy: {
          summary: {
            headline: "",
            summaryDescription: "Non-refundable",
          },
          assessmentType: AirPolicyAssessmentTypeEnum.RESTRICTION,
          fee: this.money(0),
          value: {
            seat: ValueSeatEnum.UNKNOWN,
          },
        },
      },
      {
        advanceChangePolicy: {
          summary: {
            headline: "",
            summaryDescription: "Change allowed for free",
          },
          assessmentType: AirPolicyAssessmentTypeEnum.BENEFIT,
          fee: this.money(0),
          value: {
            seat: ValueSeatEnum.UNKNOWN,
          },
        },
      },
      {
        seatTypePolicy: {
          summary: {
            headline: "",
            summaryDescription: "Standard seat",
          },
          assessmentType: AirPolicyAssessmentTypeEnum.NEUTRAL,
          fee: this.money(0),
          value: {
            seat: ValueSeatEnum.STANDARD,
          },
        },
      },
    ];
  };

  private airAmenities = (numEntries?: number): ComSpotnanaObtMasterModelsAirAmenity[] => {
    const allAmenities: ComSpotnanaObtMasterModelsAirAmenity[] = [
      {
        seatAmenity: {
          displayText: "79 cm seat pitch",
          seatType: "standard legroom",
          width: "wider",
          legroom: "standard",
          pitch: 31,
        },
      },
      {
        wifiAmenity: {
          displayText: "Netflix streaming capable (fee)",
          cost: "paid",
        },
      },
      {
        powerAmenity: {
          displayText: "Power & USB outlets",
          powerType: "power/usb",
          cost: "free",
          usbPort: "yes",
          powerOutlet: "yes",
        },
      },
      {
        entertainmentAmenity: {
          displayText: "Seatback on-demand & live TV",
          entertainmentType: "on-demand",
          cost: "free",
        },
      },
      {
        beverageAmenity: {
          displayText: "Alcohol (fee) & beverages provided",
          beverageType: "alcoholic and nonalcoholic",
          alcoholCost: "paid",
        },
      },
      {
        aircraftAmenity: {
          displayText: "321 (narrowbody)",
          aircraftType: "narrowbody",
          aircraftModel: "A321",
        },
      },
      {
        layoutAmenity: {
          displayText: "3-3 seat layout",
          directAisleAccess: "no",
        },
      },
      {
        maskAmenity: {
          displayText: "Face covering not required",
          maskDescription:
            "Passengers are not required to wear a face covering throughout their journey",
          maskAttrDescription: "no",
        },
      },
      {
        blockedAdjacentSeatsAmenity: {
          displayText: "No blocked adjacent seats",
          blockedAdjacentSeatsDescription: "Adjacent seats are not blocked on this flight",
          blockedAdjacentSeatsAttrDescription: "no",
        },
      },
      {
        passengerCapacityAmenity: {
          displayText: "Standard passenger capacity",
          passengerCapacityDescription: "Ticket sales are not limited for this flight",
          passengerCapacityAttrDescription: "no",
        },
      },
      {
        cleaningAmenity: {
          displayText: "Enhanced aircraft cleaning nightly",
          cleaningDescription:
            "This flight features an aircraft that will be thoroughly cleaned using disinfectants on a nightly basis",
          cleaningAttrDescription: "enhanced nightly",
        },
      },
      {
        temperatureAmenity: {
          displayText: "No pre-flight temperature check",
          temperatureDescription: "A temperature check is not required before boarding",
          temperatureAttrDescription: "no",
        },
      },
    ];
    const createNumEntries =
      !numEntries || numEntries < 0
        ? this.fake.number.int({
            min: Math.floor(allAmenities.length / 2),
            max: allAmenities.length,
          })
        : numEntries;
    return this.fake.helpers.arrayElements(allAmenities, createNumEntries);
  };

  public basicTripInfo = (override: PnrOverride = {}): BasicTripInfo => {
    return {
      tripId: override.tripID ?? this.fake.helpers.replaceSymbols("##########"),
      tripName: override.tripName ?? this.fake.company.catchPhrase(),
      tripDescription: override.tripDescription ?? "",
    };
  };

  public tripDetailsResponse = (override: PnrOverride = {}): TripDetailsResponse => {
    // This should eventually be expanded to specify other PNR types, multiple PNRs, etc
    const basicTripInfo = this.basicTripInfo(override);
    const pnrs: Pnr[] = [];
    if (_.isEmpty(override.types)) {
      override.types = ["air"];
    }
    for (let i = 0; i < override.types!.length; i++) {
      const localOverride: PnrOverride = {
        ...override,
        amount: override.amounts?.[i] || override.amount,
      };
      pnrs.push(this.pnr(localOverride, override.types![i]!, basicTripInfo));
    }

    return {
      basicTripInfo,
      pnrs,
      tripStatus: _.get(
        override,
        "tripStatus",
        this.fake.helpers.arrayElement(Object.values(TripDetailsResponseTripStatusEnum)),
      ),
    };
  };

  public carSpecCode = (): CarDetailsCarSpecCodeEnum => {
    return this.fake.helpers.arrayElement(Object.values(CarDetailsCarSpecCodeEnum));
  };

  public carTransmission = (): CarDetailsCarTransmissionEnum => {
    return this.fake.helpers.arrayElement(Object.values(CarDetailsCarTransmissionEnum));
  };

  public carVendor = (): CarVendor => {
    // TODO: Maintain a list of legit vendors and randomize properly
    return {
      code: "00",
      name: "HERTZ",
    };
  };

  public carTypeCode = (): string => {
    // Appears to be a standard code https://www.acriss.org/car-codes/
    // These values are scraped from live data and provide a good sample set.
    return this.fake.helpers.arrayElement([
      "CCAR",
      "CDAR",
      "ECAR",
      "ICAR",
      "IDAR",
      "MBMR",
      "SVMR",
      "XXAR",
    ]);
  };

  public carLocationDetails = (): CarLocationDetails => {
    return {
      address: this.address(),
      // coordinates?: Latlng,
      counterLocation: this.fake.helpers.arrayElement(
        Object.values(CarLocationDetailsCounterLocationEnum),
      ),
      // operatingSchedule?: OperatingSchedule;
    };
  };

  public carRateDetails = (override: PnrOverride = {}): CarRateDetails => {
    return {
      rateType: this.fake.helpers.arrayElement([
        CarRateDetailsRateTypeEnum.UNKNOWN,
        CarRateDetailsRateTypeEnum.GUARANTEED,
        CarRateDetailsRateTypeEnum.PREPAID,
      ]),
      carRateComponents: [
        {
          componentType: this.fake.helpers.arrayElement(
            Object.values(ComSpotnanaObtMasterModelsCarRateComponentComponentTypeEnum),
          ),
          amount: this.money(override.amount),
          // mileageAllowance?: Length;
          // extraMileageCharge?: Money;
        },
      ],
      // carExtras?: CarExta[];
      refundable: this.fake.helpers.arrayElement([
        CarRateDetailsRefundableEnum.UNKNOWN_REFUNDABLE,
        CarRateDetailsRefundableEnum.REFUNDABLE,
        CarRateDetailsRefundableEnum.NON_REFUNDABLE,
      ]),
      fareType: this.fake.helpers.arrayElement([
        CarRateDetailsFareTypeEnum.PUBLISHED,
        CarRateDetailsFareTypeEnum.CORPORATE,
        CarRateDetailsFareTypeEnum.SPOTNANA,
        CarRateDetailsFareTypeEnum.UNKNOWN,
      ]),
    };
  };

  public carPnr = (override: PnrOverride = {}): CarPnr => {
    const carTypeCode = this.carTypeCode();
    return {
      carDetails: {
        carId: this.fake.cid.ID(), // live data is a base64-encoded string (no idea what it actually represents)
        // Note: spec+transmission are random and will not necessarily match the values encoded into typeCode
        carSpecCode: this.carSpecCode(),
        carTransmission: this.carTransmission(),
        carTypeCode,
        displayName: CarRentalClassMapper.getCarClass(carTypeCode),
        carVendor: this.carVendor(),
        imageGroups: this.imageGroup(),
        carAmenities: {
          numDoors: 0, // Live data uses zeroes?!
          numLargeBags: this.fake.number.int({ min: 0, max: 6 }),
          numSeatBelts: this.fake.number.int({ min: 0, max: 6 }),
          numSeats: 0, // Live data uses zeroes?!
          numSmallBags: this.fake.number.int({ min: 0, max: 6 }),
        },
      },
      carReservationDetails: {
        vendorConfirmationId: this.fake.cid.ID(),
        numCars: 1,
        pickupDetails: {
          pickupDateTime: {
            iso8601: Time.normalizeDateTime(
              this.fake.date.recent().toISOString(),
              undefined,
              true,
            )!,
          },
          pickupLocation: this.carLocationDetails(),
        },
        dropOffDetails: {
          dropOffDateTime: {
            iso8601: Time.normalizeDateTime(this.fake.date.soon().toISOString(), undefined, true)!,
          },
          dropOffLocation: this.carLocationDetails(),
        },
        carRateDetails: this.carRateDetails(override),
        carCancellationPolicies: [], // TBD
        corporateId: "", // docs say example is 8731 but our data seems to be blank by default
      },
    };
  };

  public airPnr = (override: PnrOverride = {}): AirPnr => {
    const amountOverride =
      typeof override?.amount === "number"
        ? Number.parseFloat((override?.amount / 100).toFixed(2))
        : null;
    let fareAmount =
      amountOverride ?? this.fake.number.float({ min: 500, max: 10000, multipleOf: 0.01 });
    const fareTaxAmount = amountOverride
      ? 0
      : this.fake.number.float({
          min: 1,
          max: 0.5 * fareAmount,
          multipleOf: 0.01,
        });
    fareAmount -= fareTaxAmount;
    const ticketNumber =
      override?.ticketNumber || this.fake.helpers.replaceSymbols("#############");
    const issuedDate = Time.normalizeDate(this.fake.date.recent().toISOString())!;
    // Grab some dates for the flight legs
    const dates: string[] = [
      this.fake.date.soon(),
      this.fake.date.soon(),
      this.fake.date.soon(),
      this.fake.date.soon(),
    ]
      .sort()
      .map((date: Date) => Time.normalizeDateTime(date.toISOString(), undefined, true)!);
    // Build some airline info
    const originAirport = this.fake.travel.airport();
    const destAirport = this.fake.travel.airport();
    const airline = this.fake.travel.airline(true); // ensure we have a level2-compatible airline
    const airlineNum1 = this.fake.helpers.replaceSymbols("####"); // not sure what this is, but samples are 4-digit strings of numbers
    const airlineNum2 = this.fake.helpers.replaceSymbols("####"); // not sure what this is, but samples are 4-digit strings of numbers
    return {
      itineraryInfo: {
        // Note for the future when we generate these dynamically:
        // legId and flightId are unique, so [0,0]+[0,1]+[1,2]+...
        legs: [
          {
            legId: "0",
            flights: [
              {
                flightId: "0",
                flightInfo: {
                  departureDateTime: {
                    iso8601: dates[0] ?? "",
                  },
                  arrivalDateTime: {
                    iso8601: dates[1] ?? "",
                  },
                  origin: originAirport.code,
                  destination: destAirport.code,
                  marketing: {
                    num: airlineNum1,
                    airlineCode: airline.carrierCode!,
                  },
                  operating: {
                    num: airlineNum1,
                    airlineCode: airline.carrierCode!,
                  },
                  hiddenStops: [],
                  vendorConfirmationNumber: this.fake.helpers
                    .replaceSymbols("******")
                    .toUpperCase(),
                  flightCabin: this.flightCabin(),
                  bookingCode: "U",
                  flightStatus: FlightDetailsFlightStatusEnum.CONFIRMED,
                  meals: [FlightDetailsMealsEnum.FOOD_FOR_PURCHASE],
                  amenities: this.airAmenities(),
                  upas: this.upas(),
                },
                seats: [
                  {
                    travelerId: "0",
                    ancillaryId: "0#0",
                    seatInfo: {
                      amount: this.money(0),
                      number: this.fake.helpers.replaceSymbols("##?").toUpperCase(),
                      flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                    },
                  },
                ],
              },
            ],
            brandName: "Main Cabin",
            utas: this.utas(),
            validatingAirline: airline.carrierCode!,
          },
          {
            legId: "1",
            flights: [
              {
                flightId: "1",
                flightInfo: {
                  departureDateTime: {
                    iso8601: dates[2] ?? "",
                  },
                  arrivalDateTime: {
                    iso8601: dates[3] ?? "",
                  },
                  origin: destAirport.code, // Return trip; let's just reverse the airports
                  destination: originAirport.code,
                  marketing: {
                    num: airlineNum2,
                    airlineCode: airline.carrierCode!,
                  },
                  operating: {
                    num: airlineNum2,
                    airlineCode: airline.carrierCode!,
                  },
                  hiddenStops: [],
                  vendorConfirmationNumber: "JMVA3H",
                  flightCabin: this.flightCabin(),
                  bookingCode: "X",
                  flightStatus: FlightDetailsFlightStatusEnum.CONFIRMED,
                  meals: [FlightDetailsMealsEnum.FOOD_FOR_PURCHASE],
                  amenities: this.airAmenities(),
                  upas: this.upas(),
                },
                seats: [
                  {
                    travelerId: "0",
                    ancillaryId: "0#1",
                    seatInfo: {
                      amount: this.money(0),
                      number: "25F",
                      flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                    },
                  },
                ],
              },
            ],
            brandName: "Main Cabin",
            utas: this.utas(),
            validatingAirline: airline.carrierCode!,
          },
        ],
      },
      ticketInfos: [
        {
          travelerId: "0",
          ticketNumber,
          issuedDateTime: {
            iso8601: Time.normalizeDate(issuedDate)!,
          },
          status: AirTicketStatusEnum.ISSUED,
          amount: {
            base: this.money(fareAmount, "USD"),
            tax: this.money(fareTaxAmount, "USD"),
          },
          flightCoupons: [
            {
              flightId: "0",
              legId: "0",
              status: ComSpotnanaObtMasterModelsAirFlightCouponStatusEnum.NOT_FLOWN,
            },
            {
              flightId: "1",
              legId: "1",
              status: ComSpotnanaObtMasterModelsAirFlightCouponStatusEnum.NOT_FLOWN,
            },
          ],
          ancillaries: [],
          validatingAirlineCode: airline.carrierCode!,
          ticketExchangeInfo: {
            originalTicketNumber: "",
            addCollect: {
              base: this.money(0),
              tax: this.money(0),
            },
            penalty: this.money(0),
            isExchangeable: true,
          },
          airTicketRefundInfo: {
            refundAmount: {
              base: this.money(0),
              tax: this.money(0),
            },
            penalty: this.money(0),
            isRefundable: false,
          },
        },
      ],
      paxInfos: [
        {
          travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
          numPax: 1,
          farePerPax: {
            base: this.money(fareAmount, "USD"),
            tax: this.money(fareTaxAmount, "USD"),
          },
        },
      ],
      totalFareInfo: {
        base: this.money(fareAmount, "USD"),
        tax: this.money(fareTaxAmount, "USD"),
      },
    };
  };

  public hotelPnr = (override: PnrOverride = {}): HotelPnr => {
    const [checkInDateTime, checkOutDateTime] = [
      this.fake.date.recent(),
      this.fake.date.recent(),
    ].sort() as [Date, Date];
    const numNights = Math.floor(
      Math.abs(
        DateTime.fromJSDate(checkOutDateTime).diff(DateTime.fromJSDate(checkInDateTime)).as("days"),
      ),
    );

    const amountOverride =
      typeof override?.amount === "number"
        ? Number.parseFloat((override?.amount / 100).toFixed(2))
        : null;

    let amount =
      amountOverride ?? this.fake.number.float({ min: 500, max: 10000, multipleOf: 0.01 });
    const taxAmount = this.fake.number.float({
      min: 0,
      max: 0.125 * amount,
      multipleOf: 0.01,
    });
    amount -= taxAmount;

    const pnr: HotelPnr = {
      hotelInfo: {
        address: this.address(),
        // coordinates?: Latlng,
        hotelId: this.fake.helpers.replaceSymbols("#########"),
        name: this.fake.company.name(),
        phone: [this.fake.helpers.arrayElement([this.fake.helpers.replaceSymbols("###55501##")])],
        fax: [this.fake.helpers.arrayElement([this.fake.helpers.replaceSymbols("###55501##")])],
        email: [this.fake.helpers.arrayElement([this.fake.internet.exampleEmail()])],
        starRating: this.fake.number.float({ min: 0, max: 5, multipleOf: 0.5 }),
        hotelChainCode: "00",
        hotelAmenities: this.hotelAmenities(),
        imageSets: this.imageSets(),
      },
      reservationInfo: {
        bookingInfo: {
          checkInTime: {
            iso8601: DateTime.fromJSDate(checkInDateTime).toFormat("HH:mm"),
          },
          checkOutTime: {
            iso8601: DateTime.fromJSDate(checkOutDateTime).toFormat("HH:mm"),
          },
          checkInDate: {
            iso8601: DateTime.fromJSDate(checkInDateTime).toFormat("yyyy-MM-dd"),
            // This zoneId might correspond to a timezone, but we don't know for sure
            zoneId: "America/Chicago",
          },
          checkOutDate: {
            iso8601: DateTime.fromJSDate(checkOutDateTime).toFormat("yyyy-MM-dd"),
            zoneId: "America/Chicago",
          },
          GuestOccupancies: [
            {
              numberOfAdults: this.fake.number.float({ min: 1, max: 3 }),
              numberOfChildren: 0,
              ageOfChildren: [],
            },
          ],
          // Probably numberOfRooms and number of items in roomInfos must correlate, let's do 1 for now
          numberOfRooms: 1,
          vendorConfirmationNumber: this.fake.helpers.replaceSymbols("##########"),
        },
        roomInfos: [
          {
            bedInfos: [
              {
                bedCount: 1,
                bedType: BedInfoBedTypeEnum.KING,
              },
            ],
            cancellationPolicy: {
              refundable: HotelCancellationPolicyRefundableEnum.TRUE,
              terms: [
                {
                  penalty: {
                    // Not sure what is the relation to the PNR amount this should have
                    penaltyAmount: this.money(),
                  },
                  deadline: {
                    deadlineAbsolute: {
                      iso8601: checkInDateTime.toISOString(),
                    },
                  },
                },
              ],
            },
            displayName: "Spectacular King Room",
            roomRateInfo: {
              nightlyRate: [
                {
                  base: this.money(amount / numNights),
                  tax: this.money(taxAmount / numNights),
                  roomFees: [
                    {
                      amount: this.money(),
                      feeType: RoomFeeFeeTypeEnum.UNKNOWN,
                    },
                  ],
                  taxBreakdown: [],
                },
              ],
              totalRate: {
                base: this.money(amount),
                tax: this.money(taxAmount),
                roomFees: [
                  {
                    amount: amountOverride ? this.money(0) : this.money(),
                    feeType: RoomFeeFeeTypeEnum.UNKNOWN,
                  },
                ],
                taxBreakdown: [],
              },
              rateSource: RoomRateInfoRateSourceEnum.BOOKING_COM,
              rateType: RoomRateInfoRateTypeEnum.PUBLISHED,
              ratePlanName: "Spectacular, Guest room, 1 King - Booking.com rate",
              isCvvRequired: false,
            },
            roomClasses: [],
            roomType: HotelRoomRoomTypeEnum.ROOM,
            // Space is not a typo, this happens in real data
            roomDescription: " Room",
            hotelRoomMeals: {
              mealsIncluded: [],
              mealType: HotelRoomMealsMealTypeEnum.ROOM_ONLY,
            },
            roomAmenities: this.roomAmenities(),
            imageSets: this.imageSets(),
          },
        ],
      },
    };

    return pnr;
  };

  private imageSets = (): HotelImageSet[] => {
    return [
      {
        category: this.fake.helpers.arrayElement(Object.values(HotelImageSetCategoryEnum)),
        imageGroup: this.imageGroup()[0]!,
      },
    ];
  };

  private hotelAmenities = (numEntries?: number): HotelAmenity[] => {
    const createNumEntries =
      !numEntries || numEntries < 0 ? this.fake.number.float({ min: 1, max: 20 }) : numEntries;

    const amenities = this.fake.helpers.arrayElements(
      Object.values(HotelAmenityHotelAmenityTypeEnum),
      createNumEntries,
    );
    const fullAmenities: HotelAmenity[] = amenities.map((amenity) => {
      return {
        hotelAmenityType: amenity,
        additionalInfo: amenity,
        isComplimentary: true,
      };
    });

    return fullAmenities;
  };

  private roomAmenities = (numEntries?: number): RoomAmenitiy[] => {
    const createNumEntries =
      !numEntries || numEntries < 0 ? this.fake.number.float({ min: 1, max: 20 }) : numEntries;

    const amenities = this.fake.helpers.arrayElements(
      Object.values(RoomAmenitiyRoomAmenityTypeEnum),
      createNumEntries,
    );
    const fullAmenities: RoomAmenitiy[] = amenities.map((amenity) => {
      return {
        roomAmenityType: amenity,
        additionalInfo: amenity,
        isComplimentary: true,
      };
    });

    return fullAmenities;
  };

  public pnr = (override: PnrOverride = {}, type: PnrType, _basicTripInfo?: BasicTripInfo): Pnr => {
    const basicTripInfo = _basicTripInfo ?? this.basicTripInfo(override);
    // Dates for created/updated
    const [createdAt, updatedAt] = [this.fake.date.recent(), this.fake.date.recent()]
      .sort()
      .map((date: Date) => Time.normalizeDateTime(date.toISOString(), undefined, true)!);
    // Generate a bunch of values that are used in more than one place within the PNR.
    const pnrID = override?.pnrID || this.fake.helpers.replaceSymbols("##########");
    const userID = override?.userID || this.fake.string.uuid();
    const userEmail = override?.userEmail || this.fake.internet.exampleEmail();
    const userFirstName = override?.userFirstName || this.fake.person.firstName();
    const userLastName = override?.userLastName || this.fake.person.lastName();
    const userGender: UserGenderEnum =
      override?.userGender ||
      this.fake.helpers.arrayElement([UserGenderEnum.MALE, UserGenderEnum.FEMALE]);
    const bookerEmail = override?.bookerEmail || this.fake.internet.exampleEmail();
    const bookerFirstName = override?.bookerFirstName || this.fake.person.firstName();
    const bookerLastName = override?.bookerLastName || this.fake.person.lastName();
    const managerUserID = override?.managerUserID || this.fake.string.uuid();
    const managerEmail = override?.managerEmail || this.fake.internet.exampleEmail();
    const knownTravelerNumber = this.fake.helpers.replaceSymbols("######");
    const organizationAgencyID = this.fake.string.uuid();
    const paymentEntityID = this.fake.string.uuid();
    const organizationID = override?.organizationID || this.fake.string.uuid();
    const legalEntityID = override?.legalEntityID || this.fake.string.uuid();
    const serviceFeeAmount = this.fake.number.float({ multipleOf: 0.01 });
    const serviceFeeTaxAmount = this.fake.number.float({ multipleOf: 0.01 });
    const orgBookingTmcID = this.fake.string.uuid();
    const orgContractingTmcID = this.fake.string.uuid(); // FYI this corresponds to Center's ID within Spotnana
    // A bit more work to generate a reasonable future card expiration
    const cardExpiryYear =
      override?.cardExpiryYear || this.fake.date.future({ years: 10 }).getFullYear();
    let cardExpiryMonth = override?.cardExpiryMonth;
    if (!cardExpiryMonth) {
      let minMonth = 1;
      const now = new Date();
      if (cardExpiryYear <= now.getFullYear()) {
        minMonth = now.getMonth() + 1;
      }
      cardExpiryMonth = this.fake.number.int({
        min: minMonth,
        max: 12,
      }) as PnrOverride["cardExpiryMonth"];
    }
    const paymentInfos: PaymentInfo[] = [
      {
        applicableTo: [
          PaymentInfoApplicableToEnum.AIR,
          PaymentInfoApplicableToEnum.HOTEL,
          PaymentInfoApplicableToEnum.CAR,
          PaymentInfoApplicableToEnum.RAIL,
        ],
        card: {
          id: this.fake.string.uuid(),
          type: CardTypeEnum.UNKNOWN,
          company: CardCompanyEnum.MASTERCARD,
          name: `${userFirstName} ${userLastName}`,
          address: {
            addressLines: [],
            regionCode: "",
          },
          number: this.fake.helpers.replaceSymbols(`5XXXXXXXXXXX${override?.cardLast4 || "####"}`),
          // Both the "nested" expiry and top level exist in the data. Not sure which is deprecated, so just include both
          expiry: {
            expiry: {
              expiryMonth: cardExpiryMonth!,
              expiryYear: cardExpiryYear,
            },
          },
          expiryMonth: cardExpiryMonth!,
          expiryYear: cardExpiryYear,
          cvv: "", // We should never get cvv info from spotnana
          label: "CenterCard",
        },
        accessType: override?.usesSharedPaymentCard
          ? PaymentInfoAccessTypeEnum.CENTRALISED
          : PaymentInfoAccessTypeEnum.PERSONAL,
        access: {
          accessType: override?.usesSharedPaymentCard
            ? CreditCardAccessAccessTypeEnum.CENTRALISED
            : CreditCardAccessAccessTypeEnum.PERSONAL,
          entityIds: [paymentEntityID],
          entities: [
            {
              entityId: paymentEntityID,
              centralCardAccessLevel: override?.usesSharedPaymentCard
                ? CardAccessEntityCentralCardAccessLevelEnum.ORGANIZATION
                : CardAccessEntityCentralCardAccessLevelEnum.UNKNOWN,
            },
          ],
        },
      },
    ];
    // Add the details specific to this type
    const pnrDetails: ComSpotnanaObtMasterModelsPnrDetails = {};
    switch (type) {
      case "air":
        pnrDetails.airPnr = this.airPnr(override);
        break;
      case "car":
        pnrDetails.carPnr = this.carPnr(override);
        break;
      case "hotel":
        pnrDetails.hotelPnr = this.hotelPnr(override);
        break;
      default:
        throw new Error(`Invalid pnr type: ${type as string} (more types coming soon!)`);
    }
    // More of this needs to be split out into fully-faked data, but it's enough for now to unblock other work
    return {
      pnrId: pnrID,
      pnrDetails,
      pnrVersion: 14,
      owningPcc: "LA5K",
      createdAt: {
        iso8601: createdAt ?? "",
      },
      updatedAt: {
        iso8601: updatedAt ?? "",
      },
      bookingStatus: PnrBookingStatusEnum.CONFIRMED,
      basicTripInfo,
      cost: {
        payments: [],
      },
      iataNumber: "",
      serviceFee: {
        fare: {
          base: this.money(serviceFeeAmount, "USD"),
          tax: this.money(serviceFeeTaxAmount, "USD"),
        },
        ticketNumber: pnrDetails.airPnr?.ticketInfos?.[0]?.ticketNumber ?? "",
        status: ServiceFeeStatusEnum.UNKNOWN,
      },
      travelerDetails: [
        {
          travelerId: "0",
          persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
          travelerInfo: {
            user: {
              dob: {
                iso8601: "1996-10-11",
              },
              email: userEmail,
              gender: userGender,
              identityDocs: [
                {
                  ktn: {
                    number: knownTravelerNumber,
                    issueCountry: "US",
                  },
                },
              ],
              name: {
                family1: userLastName,
                family2: "",
                given: userFirstName,
                middle: "",
              },
              phoneNumbers: [
                {
                  countryCode: 0,
                  countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
                  extension: "",
                  isoCountryCode: "",
                  italianLeadingZero: false,
                  nationalNumber: 0,
                  numberOfLeadingZeros: 0,
                  preferredDomesticCarrierCode: "",
                  rawInput: this.fake.helpers.replaceSymbols("###55501##"),
                  type: PhoneNumberTypeEnum.MOBILE,
                },
                {
                  countryCode: 0,
                  countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
                  extension: "",
                  isoCountryCode: "",
                  italianLeadingZero: false,
                  nationalNumber: 0,
                  numberOfLeadingZeros: 0,
                  preferredDomesticCarrierCode: "",
                  rawInput: this.fake.helpers.replaceSymbols("###55501##"),
                  type: PhoneNumberTypeEnum.MOBILE,
                },
              ],
              title: UserTitleEnum.TITLE_UNKNOWN,
            },
            userBusinessInfo: {
              designation: "",
              email: userEmail,
              employeeId: userEmail,
              legalEntityId: {
                id: legalEntityID,
              },
              managerBasicInfo: {
                userOrgId: {
                  organizationAgencyId: {
                    id: organizationAgencyID,
                  },
                  organizationId: {
                    id: organizationID,
                  },
                  userId: {
                    id: managerUserID,
                  },
                },
                persona: UserBasicInfoPersonaEnum.EMPLOYEE,
                email: managerEmail,
                name: {
                  family1: this.fake.person.lastName(),
                  family2: "",
                  given: this.fake.person.firstName(),
                  middle: "",
                },
                profilePicture: this.image(0),
                tier: UserBasicInfoTierEnum.BASIC,
              },
              office: this.office(legalEntityID),
              organizationId: {
                id: organizationID,
              },
            },
            userOrgId: {
              organizationAgencyId: {
                id: organizationAgencyID,
              },
              organizationId: {
                id: organizationID,
              },
              userId: {
                id: userID,
              },
              tmcInfo: {
                id: {
                  id: orgBookingTmcID,
                },
                primaryServiceProviderTmc: {
                  tmcId: {
                    id: orgBookingTmcID,
                  },
                },
                secondaryServiceProviderTmcs: [],
                partnerTmcId: {
                  id: orgContractingTmcID,
                },
              },
              tmcBasicInfo: {
                contractingTmc: {
                  id: {
                    id: orgContractingTmcID,
                  },
                },
                bookingTmc: {
                  id: {
                    id: orgBookingTmcID,
                  },
                },
              },
            },
            persona: TravelerPersonaEnum.EMPLOYEE,
            isActive: false,
            tier: TravelerTierEnum.BASIC,
          },
        },
      ],
      paymentInfos,
      customFields: [], // This appears to be blank in live data (for now)
      bookingHistory: [
        {
          bookerInfo: {
            name: `${bookerFirstName} ${bookerLastName}`,
            email: bookerEmail,
            role: BookerInfoRoleEnum.TRAVELER,
            tmcName: "Center",
          },
          bookingInfo: {
            updatedDateTime: {
              iso8601: this.fake.date.recent().toISOString(),
            },
            status: BookingInfoStatusEnum.BOOKED,
          },
        },
      ],
    };
  };

  public createFakeSpotnanaAirPNR = (override?: PnrOverride): Pnr => {
    return this.fake.travel.spotnana.pnr(override, "air");
  };

  public convertSpotnanaPnrToCard = ({
    pnr,
    userID,
    orgID,
  }: {
    orgID: string;
    pnr: Pnr;
    userID: string;
  }): ICard => {
    const bookerName = _.get(pnr, "bookingHistory[0].bookerInfo.name");
    if (!bookerName) {
      throw new Error("Bad test data: PNR generated without a bookerInfo.name");
    }
    const nameParts = bookerName.split(/\s+/);
    const [firstName] = nameParts[0] || "";
    const [lastName] = nameParts.slice(-1) || "";

    if (!pnr?.paymentInfos?.[0]?.card?.expiry?.expiry) {
      throw new Error("Bad test data: PNR generated without card expiry");
    }
    const expiryYear = pnr.paymentInfos[0].card.expiry.expiry.expiryYear.toString().slice(-2);
    const expiryMonth = pnr.paymentInfos[0].card.expiry.expiry.expiryMonth
      .toString()
      .padStart(2, "0");
    const expirationYYMM = expiryYear + expiryMonth;

    return {
      balance: this.fake.number.int({ min: 0, max: 10_000 }),
      cardBehavior: CardBehavior.standard,
      cardFormat: this.fake.helpers.arrayElement([CardFormat.physical, CardFormat.virtual]),
      cardholder: { firstName, lastName },
      cardholderID: userID,
      cardProgramInstanceID: this.fake.helpers.replaceSymbols("############"),
      cardReferenceID: this.fake.helpers.replaceSymbols("########"),
      expirationYYMM,
      firstName,
      isProvisioning: false,
      ID: this.fake.cid.ID(),
      last4: pnr.paymentInfos[0].card.number.slice(-4),
      lastName,
      limit: 10_000,
      orgID,
      statusCode: CardStatus.Open,
      timeStamp: this.fake.date.recent().toISOString(),
      type: CardProgramType.credit,
    };
  };

  public convertAirfareSpotnanaPnrToExpense = (
    pnr: Pnr,
    userID: string,
    bookingDateInput?: string,
  ): IExpense => {
    const bookerName = _.get(pnr, "bookingHistory[0].bookerInfo.name");
    const bookingDate = bookingDateInput ?? _.get(pnr, CommonPNRProperties.bookingDate);
    const bookingAmount = Math.trunc(SpotnanaPnrHandler.getAllPossibleAmounts(pnr).amount);

    // We'll need to extract some data from the airfare record, and converting
    // to "booking" standard is the easiest way to access it.
    const [airfare] = SpotnanaPnrHandler.mapToAirfareDetails(pnr);
    const { mcc } = TravelDataUtils.getAirlineByCode(airfare!.issuingCarrier!);
    // overwrite level2Data
    return {
      ID: this.fake.cid.ID(),
      amount: bookingAmount,
      merchant: {
        categoryCode: mcc!,
        name: airfare!.issuingCarrierName!,
        rawName: airfare!.issuingCarrierName!,
      },
      merchantData: {
        name: airfare?.issuingCarrierName,
      },
      costCenterID: "",
      approvals: [],
      currencyCode: "USD",
      dateTime: bookingDate!,
      expenseTypeID: "",
      flags: [],
      hasSplits: false,
      isASplit: false,
      isMileage: false,
      isPersonal: false,
      isTransactionSettled: false,
      requiresAttention: false,
      splits: [],
      status: "readyToPost",
      transactionID: "",
      userFullName: bookerName!,
      userID,
    };
  };

  public convertAirfareSpotnanaExpenseToLevel2 = (
    pnr: Pnr,
    expense: Partial<IExpense>,
  ): Partial<IExpenseSummary> => {
    // We need to re-map this back from IAirfareDetails to ILevel2Airfare
    // For some reason typescript is ok just assigning this despite the
    // different values between the two types.
    const airfareList: ILevel2Airfare[] = SpotnanaPnrHandler.mapToAirfareDetails(pnr);

    for (const airfare of airfareList) {
      if (airfare.passengerName) {
        airfare.passengerName = this.convertSpotnanaNametoLevel2(
          airfare.passengerName,
          BookingType.airfare,
        );
      }
      for (const leg of airfare.flightLegs!) {
        leg.travelDate = (leg as IFlightDetails).departureDate;
      }
    }

    return {
      ID: expense.ID,
      orgID: expense.orgID,
      userID: expense.userID,
      last4: SpotnanaPnrHandler.getCardLast4(pnr)[0],
      transactionDateTime: expense.dateTime,
      postedDateTime: expense.dateTime,
      merchant: expense.merchant!.name,
      location: "city, state", // TODO: we don't have city/state in spotnana data, someday we should add to airport data and look up
      type: "Debit",
      amountDue: expense.amount,
      // product: [],
      level2Data: {
        airfare: airfareList,
      },
    };
  };

  public createFakeSpotnanaHotelPNR = (override?: PnrOverride): Pnr => {
    const randomHotel = this.fake.helpers.arrayElement(Object.values(MCCGroups.lodging.mccs));
    const merchant = override?.merchantName ?? randomHotel.name;
    const bookerEmail = override?.bookerEmail || this.fake.internet.exampleEmail();
    const pnr = this.fake.travel.spotnana.pnr(override, "hotel");

    // overwrite rentalCompany, so we can use the known MCC, if needed from the function that calls this
    _.set(pnr, HotelPNRDataMap.hotelName, merchant);
    _.set(pnr, CommonPNRProperties.bookerEmail, bookerEmail);

    return pnr;
  };

  // eslint-disable-next-line max-params
  public convertHotelSpotnanaPnrToExpense = (
    pnr: Pnr,
    mcc: string,
    userID: string,
    dateTime?: string,
  ): IExpense => {
    // TODO: MCC -> Rental Company table
    const hotelName = _.get(pnr, HotelPNRDataMap.hotelName);
    const bookingCheckinInfo = _.get(pnr, HotelPNRDataMap.bookingCheckinInfo);

    const expenseDateTime =
      dateTime ||
      Time.parseDateTime(
        `${bookingCheckinInfo?.checkInDate?.iso8601}T${bookingCheckinInfo?.checkInTime?.iso8601}`,
        bookingCheckinInfo?.checkInDate?.zoneId,
      )!.toISO();

    const bookerLastName = _.get(pnr, CommonPNRProperties.renterFirstName);
    const bookerFirstName = _.get(pnr, CommonPNRProperties.renterLastName);
    const bookingAmount = Math.trunc(SpotnanaPnrHandler.getAllPossibleAmounts(pnr).amount);

    // overwrite level2Data
    return {
      ID: this.fake.cid.ID(),
      amount: bookingAmount,
      merchant: {
        categoryCode: mcc,
        name: hotelName!,
        rawName: hotelName!,
      },
      merchantData: {
        name: hotelName,
      },
      costCenterID: "",
      approvals: [],
      currencyCode: "USD",
      dateTime: expenseDateTime,
      expenseTypeID: "",
      flags: [],
      hasSplits: false,
      isASplit: false,
      isMileage: false,
      isPersonal: false,
      isTransactionSettled: false,
      requiresAttention: false,
      splits: [],
      status: "readyToPost",
      transactionID: "",
      userFullName: `${bookerFirstName} ${bookerLastName}`,
      userFirstName: bookerFirstName,
      userLastName: bookerLastName,
      userID,
    };
  };

  public convertHotelSpotnanaExpenseToLevel2 = (
    pnr: Pnr,
    expense: Partial<IExpense>,
  ): Partial<IExpenseSummary> => {
    const bookingAmount = expense.amount;
    // TODO: MCC -> Rental Company table
    const bookingCheckinInfo = _.get(pnr, HotelPNRDataMap.bookingCheckinInfo);

    const hotelName = _.get(pnr, HotelPNRDataMap.hotelName);
    let hotelPhone = _.get(pnr, HotelPNRDataMap.hotelPhone) as string | undefined;

    // phone numbers are strings in level2
    if (Array.isArray(hotelPhone)) {
      hotelPhone = (hotelPhone[0] as string) ?? "";
    }

    const hotelDetails: ILevel2Hotel = {
      folioName: pnr.pnrDetails.hotelPnr!.reservationInfo.bookingInfo!.vendorConfirmationNumber,
      arrivalDate: bookingCheckinInfo?.checkInDate?.iso8601,
      departureDate: bookingCheckinInfo?.checkOutDate?.iso8601,
      customerServiceNumber: hotelPhone,
      propertyPhoneNumber: hotelPhone,
      roomRate: _.get(pnr, HotelPNRDataMap.roomRate),
      roomTax: _.get(pnr, HotelPNRDataMap.roomTax),
    };

    return {
      ID: expense.ID,
      orgID: expense.orgID,
      userID: expense.userID,
      last4: SpotnanaPnrHandler.getCardLast4(pnr)[0],
      transactionDateTime: expense.dateTime,
      postedDateTime: expense.dateTime,
      merchant: hotelName,
      location: hotelName,
      // type: 'Debit',
      amountDue: bookingAmount,
      // product: [],
      level2Data: {
        hotel: [hotelDetails],
      },
    };
  };

  public createFakeSpotnanaCarPNR = (override?: PnrOverride): Pnr => {
    const randomRentalCompany = this.fake.helpers.arrayElement(
      Object.values(MCCGroups.carRentals.mccs),
    );
    const merchant = override?.merchantName ?? randomRentalCompany.name;
    const bookerEmail = override?.bookerEmail ?? this.fake.internet.exampleEmail();
    const renterEmail = override?.userEmail ?? bookerEmail;
    const pnr = this.fake.travel.spotnana.pnr(override, "car");

    const fakeAmount = Number.parseFloat(
      `${this.fake.number.int({
        min: 100,
        max: 9999,
      })}.${this.fake.helpers.replaceSymbols("##")}`,
    );
    const amountOverride =
      typeof override?.amount === "number"
        ? Number.parseFloat((override?.amount / 100).toFixed(2))
        : null;

    const carRateComponents = [
      {
        componentType: "APPROXIMATE_TOTAL_PRICE",
        amount: {
          amount: amountOverride ?? fakeAmount,
          convertedAmount: amountOverride ?? fakeAmount,
          convertedCurrency: "USD",
          currencyCode: "USD",
        },
      },
    ];

    // overwrite rentalCompany so we can use the known MCC, if needed from the function that calls this
    _.set(pnr, CarPNRDataMap.rentalCompany, merchant);
    _.set(pnr, CommonPNRProperties.renterEmail, renterEmail);
    _.set(pnr, CarPNRDataMap.rentalRateArray, carRateComponents);

    return pnr;
  };

  // eslint-disable-next-line max-params
  public convertVehicleSpotnanaPnrToExpense = (
    pnr: Pnr,
    mcc: string,
    userID: string,
    dateTimeInput?: string,
  ): IExpense => {
    // TODO: MCC -> Rental Company table
    const bookingRentalCompany = _.get(pnr, CarPNRDataMap.rentalCompany);
    const bookerLastName = _.get(pnr, CommonPNRProperties.renterFirstName);
    const bookerFirstName = _.get(pnr, CommonPNRProperties.renterLastName);
    const bookingAmount = Math.trunc(SpotnanaPnrHandler.getAllPossibleAmounts(pnr).amount);
    const dateTime = dateTimeInput ?? _.get(pnr, CarPNRDataMap.checkoutDate);

    // overwrite level2Data
    return {
      ID: this.fake.cid.ID(),
      amount: bookingAmount,
      merchant: {
        categoryCode: mcc,
        name: bookingRentalCompany!,
        rawName: bookingRentalCompany!,
      },
      merchantData: {
        name: bookingRentalCompany,
      },
      costCenterID: "",
      approvals: [],
      currencyCode: "USD",
      dateTime: dateTime!,
      expenseTypeID: "",
      flags: [],
      hasSplits: false,
      isASplit: false,
      isMileage: false,
      isPersonal: false,
      isTransactionSettled: false,
      requiresAttention: false,
      splits: [],
      status: "readyToPost",
      transactionID: "",
      userFullName: `${bookerFirstName} ${bookerLastName}`,
      userFirstName: bookerFirstName,
      userLastName: bookerLastName,
      userID,
    };
  };

  public convertVehicleSpotnanaExpenseToLevel2 = (
    pnr: Pnr,
    expense: Partial<IExpense>,
  ): Partial<IExpenseSummary> => {
    const bookingAmount = expense.amount;
    const bookingRentalCompany = _.get(pnr, CarPNRDataMap.rentalCompany);

    const vehicleRental = Spotnana.mapToVehicleDetails(pnr);
    return {
      ID: expense.ID,
      orgID: expense.orgID,
      userID: expense.userID,
      last4: SpotnanaPnrHandler.getCardLast4(pnr)[0],
      transactionDateTime: expense.dateTime,
      postedDateTime: expense.dateTime,
      merchant: bookingRentalCompany,
      location: bookingRentalCompany,
      // type: 'Debit',
      amountDue: bookingAmount,
      // product: [],
      level2Data: {
        rental: vehicleRental as ILevel2Rental[],
      },
    };
  };

  private convertSpotnanaNametoLevel2 = (name, bookingType) => {
    const [firstName, lastName] = name.split(/, /);
    if (bookingType === BookingType.airfare) {
      return `${lastName}/${firstName}`.toUpperCase();
    }
    if (bookingType === BookingType.vehicleRental) {
      return `${firstName} ${lastName}`;
    }
  };

  /** Some parts of IVehicleDetails are not available inside carPnr, but on pnrDetails */
  private static mapToVehicleDetails(pnr: Pnr): IVehicleDetails[] {
    const rentalClassID = pnr?.pnrDetails.carPnr?.carDetails.carTypeCode;
    const carRental: IVehicleDetails = {
      // The following fields come directly from ACx level2
      checkoutDate:
        pnr?.pnrDetails.carPnr?.carReservationDetails.pickupDetails.pickupDateTime.iso8601,
      rentalAgreementNumber: pnr?.pnrDetails.carPnr?.carReservationDetails.vendorConfirmationId,
      // there is no value for customerServiceNumber,
      rentalLocationCity:
        pnr?.pnrDetails.carPnr?.carReservationDetails.pickupDetails.pickupLocation.address.locality, // Where auto was rented
      rentalLocationState:
        pnr?.pnrDetails.carPnr?.carReservationDetails.pickupDetails.pickupLocation.address
          .administrativeArea, // State or Province where auto was rented
      rentalLocationCountry:
        pnr?.pnrDetails.carPnr?.carReservationDetails.pickupDetails.pickupLocation.address
          .regionCode, // Country where the vehicle was rented
      rentalLocationID:
        pnr?.pnrDetails.carPnr?.carReservationDetails.pickupDetails.pickupLocation.address
          .locationCode, // Agency code, phone #, or address abbreviation used to identify the auto rental
      rentalClassID,
      // rentalRateIndicator: "D",
      // rentalRate: ,
      renterName: `${pnr?.travelerDetails?.[0]?.travelerInfo?.user?.name?.given} ${pnr?.travelerDetails?.[0]?.travelerInfo?.user?.name?.family1}`,
      // programCode: undefined, // Identifies special circumstances such as frequent renter
      returnCity:
        pnr?.pnrDetails.carPnr?.carReservationDetails.dropOffDetails.dropOffLocation.address
          .locality,
      returnState:
        pnr?.pnrDetails.carPnr?.carReservationDetails.dropOffDetails.dropOffLocation.address
          .administrativeArea,
      returnCountry:
        pnr?.pnrDetails.carPnr?.carReservationDetails.dropOffDetails.dropOffLocation.address
          .regionCode,
      returnDate:
        pnr?.pnrDetails.carPnr?.carReservationDetails.dropOffDetails.dropOffDateTime.iso8601,
      returnLocationID:
        pnr?.pnrDetails.carPnr?.carReservationDetails.dropOffDetails.dropOffLocation.address
          .locationCode,
      // totalMiles: 0,
      rentalClassName: CarRentalClassMapper.getCarClass(rentalClassID),
      rentalCompany: pnr?.pnrDetails.carPnr?.carDetails.carVendor?.name,
    };

    return [carRental];
  }
}
