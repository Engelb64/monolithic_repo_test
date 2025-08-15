import * as _ from "lodash";

import {
  BookingType,
  EntityType,
  parseMerchantNameAndLocation,
  RentalRateIndicator,
  TMCName,
  type IBooking,
  type IExpense,
  type IExpenseFields,
  type IExpenseSummary,
} from "@core/center-sdk";
import { type IContext } from "@core/common";
import { fake, type PnrOverride } from "@core/fake-data";
import {
  AirTicketStatusEnum,
  AirTravelerTypePaxInfosTravelerTypeEnum,
  BedInfoBedTypeEnum,
  BookerInfoRoleEnum,
  BookingInfoStatusEnum,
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
  FlightDetailsFlightCabinEnum,
  FlightDetailsFlightStatusEnum,
  HotelAmenityHotelAmenityTypeEnum,
  HotelCancellationPolicyRefundableEnum,
  HotelRoomMealsMealTypeEnum,
  HotelRoomRoomClassesEnum,
  HotelRoomRoomTypeEnum,
  LengthUnitEnum,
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
  TravelerPersonaEnum,
  TravelerTierEnum,
  TripDetailsResponseTripStatusEnum,
  UserBasicInfoPersonaEnum,
  UserBasicInfoTierEnum,
  UserGenderEnum,
  UserTitleEnum,
  type BasicTripInfo,
  type Pnr,
  type PnrTravelerInfo,
  type User as TravelerUser,
  type TravelPreferences,
  type TripDetailsResponse,
} from "@core/tmcs";

import type { IFlightInfo } from "../interfaces/IAmadeus";
import type { IAutomationTolerancesConfig } from "../interfaces/IConfig";
import type { TMCReceiptMessage } from "../TMCReceipt";
import type { TMCSpotnanaTripDetailsSyncSQSMsg } from "../Types";

/** Based on configuration now stored in LaunchDarkly */
export const automationTolerances: IAutomationTolerancesConfig = {
  airfare: {
    incidentalThresholdAmount: 10000,
    percentageAmount: 0.01,
    transactionDate: 1,
    startDate: 1,

    departureDate: 1,
  },
  hotel: {
    incidentalThresholdAmount: 8000,
    transactionDate: 2,
    startDate: 2,
    endDate: 2,

    percentageAmount: 0.05,
  },
  vehicleRental: {
    incidentalThresholdAmount: 8000,
    transactionDate: 2,
    startDate: 2,
    endDate: 2,

    percentageAmount: 0.05,
    pickUpDate: 3,
    dropOffDate: 2,
  },
};

export const createExpenseWithMerchant = (
  merchant: IExpense["merchant"],
  ID: string,
  orgID: string,
): IExpense & {
  card: {
    last4: string;
    referenceID: string;
    type: string;
  };
  orgID: string;
} => {
  return {
    dateTime: "2022-03-24T03:11:11.000Z",
    isApproved: false,
    status: "unsubmitted",
    requiresAttention: true,
    transactionID: "UTLW9VTFRC",
    isPersonal: false,
    isMileage: false,
    fields: {} as unknown as IExpenseFields,
    isOOP: false,
    isTransactionSettled: true,
    expenseTypeID: "0001",
    splits: [],
    ID,
    flags: [],
    hasSplits: false,
    merchant,
    costCenterID: "0002",
    userID: "0001",
    userFullName: "Spender One",
    userFirstName: "Spender",
    userLastName: "One",
    postedDateTime: "2022-03-24T03:11:11.000Z",
    amount: 8088,
    isASplit: false,
    currencyCode: "USD",
    lastEventTimeStamp: "2022-03-24T03:11:14.508Z",
    approvals: [],
    customFields: {},
    orgID,
    card: {
      last4: "7654",
      referenceID: "TEST-123",
      type: "2",
    },
  };
};

export const orgTripSyncSQSRecordSample = {
  messageId: "1",
  receiptHandle: "longId",
  attributes: {
    ApproximateReceiveCount: "1",
    SentTimestamp: "1625702028674",
    SequenceNumber: "18862923793050097408",
    MessageGroupId: "testGROUP",
    SenderId: "AIDAYGK5KKUZ3ELNPDXNE",
    MessageDeduplicationId: "3f0a377ba0a4a460ecb616f6507ce0d8cfa3e704025d4fda3ed0c5ca05468728",
    ApproximateFirstReceiveTimestamp: "1625702028674",
  },
  messageAttributes: {},
  md5OfBody: "c72b9698fa1927e1dd12d3cf26ed84b2",
  eventSource: "aws:sqs",
  eventSourceARN: "arn:aws:sqs:us-west-2:563373298995:cid-dev-tmc-trips-org-sync-dlq",
  awsRegion: "us-west-2",
  body: {
    org: { ID: "3f0a377ba0a4a460ecb616", partnerFields: { spotnana: { orgID: "3f0a377ba0a0" } } },
    externalOrgID: "1234",
    tmcName: "spotnana",
  },
};

// https://apis.spotnana.com/api/version2.html#tag/Trips
export const sampleListTripsFromOrg = (): BasicTripInfo[] => {
  return [
    {
      tripDescription: "string",
      tripId: "tripID123",
      tripName: "string",
    },
  ];
};

export const travelPersonalInfo = (): TravelerUser => {
  return {
    name: {
      family1: "",
      family2: "",
      given: "",
      middle: "",
    },
    gender: UserGenderEnum.FEMALE,
  };
};

export const travelPreferences = (): TravelPreferences => {
  return {
    preferences: {
      airPref: {
        numStopPref: {
          numOfStops: 2,
        },
      },
    },
  };
};

// https://apis.spotnana.com/api/version2.html#tag/Trips/operation/tripDetails
export const sampleTripDetails = (
  bookingType: BookingType,
  tripDetails: any,
  override?: PnrOverride,
): TripDetailsResponse => {
  switch (bookingType) {
    case BookingType.airfare:
      return mockAirPnr(tripDetails, override);
    case BookingType.vehicleRental:
      return mockCarPnr(tripDetails, override);
    case BookingType.hotel:
      return mockHotelPnr(tripDetails, override);
    default:
      // @ts-expect-error TS2322
      return;
  }
};

export const samplePolicies = () => {
  return [
    {
      id: "e69f369b-609c-44d6-afff-5e4b4349fdab",
      version: 0,
      name: "DEFAULT",
      type: "DEFAULT",
      updatedAt: {
        iso8601: "2023-08-28T15:13:58Z",
      },
      currency: {
        currencyCode: "USD",
        isLinked: false,
      },
      inPolicyApprovalInfo: {
        approvalProcessType: "NONE",
        designatedApprovers: [],
        isManagerApprover: true,
        travelTypes: [],
      },
      outOfPolicyApprovalInfo: {
        approvalProcessType: "NONE",
        designatedApprovers: [],
        isManagerApprover: true,
        travelTypes: [],
      },
      userGroups: [],
      hotelPolicyRules: {
        hotelCancellation: {
          isLinked: false,
          hotelCancellationProps: {
            type: "NONE",
          },
        },
        hotelStarRating: {
          isLinked: false,
          hotelStarRatingProps: {
            ratingRange: {
              min: 0,
              max: 5,
            },
          },
        },
      },
      airPolicyRules: {
        flightTicketsRefundable: {
          isLinked: false,
          flightTicketsRefundableProps: {
            type: "NONE",
          },
        },
        flightTicketsChangeable: {
          isLinked: false,
          flightTicketsChangeableProps: {
            type: "NONE",
          },
        },
      },
      airOopReasonCodes: {
        props: {},
      },
      hotelOopReasonCodes: {
        props: {},
      },
      carOopReasonCodes: {
        props: {},
      },
      railOopReasonCodes: {
        props: {},
      },
    },
  ];
};

const mockHotelPnr = (tripDetails?: any, override?: PnrOverride): TripDetailsResponse => {
  return {
    basicTripInfo: {
      tripDescription: "string",
      tripId: "tripID123",
      tripName: "string",
    },
    pnrs: [hotelPnr()],
    tripStatus: TripDetailsResponseTripStatusEnum.PENDING,
  };
};

const mockCarPnr = (tripDetails?: any, override?: PnrOverride): TripDetailsResponse => {
  // TODO: use cid-fake-data when carPnr has been added
  // const carPnr = fake.travel.spotnana.carPnr();

  return {
    basicTripInfo: {
      tripDescription: "string",
      tripId: "tripID123",
      tripName: "string",
    },
    pnrs: [carPnr()],
    tripStatus: TripDetailsResponseTripStatusEnum.PENDING,
  };
};

const mockAirPnr = ({ originatingAirline }, override?: PnrOverride): TripDetailsResponse => {
  const airPnr = fake.travel.spotnana.pnr(override, "air");
  // set a known carrier, all for empty string but not null/undefined
  if (!_.isNil(originatingAirline)) {
    // @ts-expect-error TS18048
    airPnr.pnrDetails.airPnr.itineraryInfo.legs[0].validatingAirline = originatingAirline;
  }
  return {
    basicTripInfo: {
      tripDescription: "string",
      tripId: "tripID123",
      tripName: "string",
    },
    pnrs: [airPnr as unknown as Pnr],
    tripStatus: TripDetailsResponseTripStatusEnum.PENDING,
  };
};

export const sampleTripDetailsWithMultiplePnrs = (): TripDetailsResponse => {
  return {
    basicTripInfo: {
      tripId: "1273137469",
      tripName: "(Mar 21, 2022) SFO -> NYC",
      tripDescription: "",
    },
    pnrs: [
      fake.travel.spotnana.pnr({}, "air"),
      fake.travel.spotnana.pnr({}, "air"),
      fake.travel.spotnana.pnr({}, "air"),
    ],
    tripStatus: TripDetailsResponseTripStatusEnum.COMPLETED,
  };
};

export const sampleTripDetailsPnrWithMultipleTravelers = (): TripDetailsResponse => {
  return {
    basicTripInfo: {
      tripId: "7472282755",
      tripName: "Trip to CPH",
      tripDescription: "",
    },
    pnrs: [
      {
        pnrId: "7831115487",
        pnrDetails: {
          airPnr: {
            itineraryInfo: {
              // @ts-expect-error TS2532
              legs: fake.spotnana.createFakeSpotnanaAirPNR().pnrDetails.airPnr.itineraryInfo.legs,
            },
            ticketInfos: [
              {
                travelerId: "0",
                ticketNumber: "1177693403495",
                issuedDateTime: { iso8601: "2022-03-04" },
                status: AirTicketStatusEnum.ISSUED,
                amount: {
                  base: {
                    amount: 460,
                    convertedAmount: 460,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 431.17,
                    convertedAmount: 431.17,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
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
                validatingAirlineCode: "SK",
                ticketExchangeInfo: {
                  originalTicketNumber: "",
                  addCollect: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isExchangeable: false,
                },
                airTicketRefundInfo: {
                  refundAmount: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isRefundable: false,
                },
              },
              {
                travelerId: "1",
                ticketNumber: "1177693403496",
                issuedDateTime: { iso8601: "2022-03-04" },
                status: AirTicketStatusEnum.ISSUED,
                amount: {
                  base: {
                    amount: 460,
                    convertedAmount: 460,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 431.17,
                    convertedAmount: 431.17,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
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
                validatingAirlineCode: "SK",
                ticketExchangeInfo: {
                  originalTicketNumber: "",
                  addCollect: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isExchangeable: false,
                },
                airTicketRefundInfo: {
                  refundAmount: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isRefundable: false,
                },
              },
            ],
            paxInfos: [
              {
                travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
                numPax: 1,
                farePerPax: {
                  base: {
                    amount: 460,
                    convertedAmount: 460,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 431.17,
                    convertedAmount: 431.17,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
              },
              {
                travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
                numPax: 1,
                farePerPax: {
                  base: {
                    amount: 460,
                    convertedAmount: 460,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 431.17,
                    convertedAmount: 431.17,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
              },
            ],
            totalFareInfo: {
              base: {
                amount: 920,
                convertedAmount: 920,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
              tax: {
                amount: 862.34,
                convertedAmount: 862.34,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
            },
          },
        },
        pnrVersion: 56,
        owningPcc: "LA5K",
        createdAt: { iso8601: "2022-03-03T22:27:45.101683Z" },
        updatedAt: { iso8601: "2022-03-08T21:51:31.654923Z" },
        bookingStatus: PnrBookingStatusEnum.CONFIRMED,
        basicTripInfo: { tripId: "", tripName: "", tripDescription: "" },
        cost: { payments: [] },
        iataNumber: "",
        serviceFee: {
          fare: {
            base: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
            tax: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
          },
          ticketNumber: "",
          status: ServiceFeeStatusEnum.UNKNOWN,
        },
        travelerDetails: [
          {
            travelerId: "0",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                dob: { iso8601: "2007-10-20" },
                email: "lnrcnbf@spotnana.com",
                gender: UserGenderEnum.MALE,
                name: {
                  family1: "McCoy",
                  family2: "",
                  given: "Leonard",
                  middle: "P",
                },
                paymentInfos: [
                  {
                    applicableTo: [],
                    card: {
                      type: CardTypeEnum.UNKNOWN,
                      company: CardCompanyEnum.AMEX,
                      name: "lnrcnbf",
                      address: { addressLines: [], regionCode: "" },
                      number: "4XXXXXXXXXXX6321",
                      cvv: "",
                      label: "",
                      expiryMonth: 1,
                      expiryYear: 2099,
                    },
                    accessType: PaymentInfoAccessTypeEnum.UNKNOWN_TYPE,
                  },
                ],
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
                    rawInput: "9258567226",
                    type: PhoneNumberTypeEnum.MOBILE,
                  },
                ],
                profilePicture: {
                  data: [""],
                  dimensions: { height: 0, width: 0 },
                  url: "https://images.spotnana.com/4f489858-3800-48eb-8c75-8630004b7125",
                },
                title: UserTitleEnum.TITLE_UNKNOWN,
              },
              userBusinessInfo: {
                email: "lnrcnbf@spotnana.com",
                employeeId: "97",
                legalEntityId: { id: "sguzilivnhfjnsaiyjbemgisovgcdnxh" },
                managerBasicInfo: {
                  userOrgId: {
                    organizationId: {
                      id: "igjpbbdcisdqhpsfzyxghjafkyhderct",
                    },
                    userId: { id: "vmkbtshsyulcjmdxlbnkhreyxadarojx" },
                  },
                  persona: UserBasicInfoPersonaEnum.EMPLOYEE,
                  email: "khdupfp@spotnana.com",
                  name: {
                    family1: "waaengf",
                    family2: "",
                    given: "khdupfp",
                    middle: "waaengf",
                  },
                  profilePicture: {
                    data: [""],
                    dimensions: { height: 0, width: 0 },
                    url: "https://images.spotnana.com/0cc020a9-7954-4142-b28f-c6d87d4be976",
                  },
                },
                organizationId: { id: "shssphvrddsticzvyrdyarpfgtcpzlgu" },
              },
              userOrgId: {
                organizationId: { id: "shssphvrddsticzvyrdyarpfgtcpzlgu" },
                userId: { id: "brvgrquqtnxwpvunryclvevmdrftccqa" },
              },
              persona: TravelerPersonaEnum.EMPLOYEE,
              isActive: false,
            },
          },
          {
            travelerId: "1",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                dob: { iso8601: "2007-10-20" },
                email: "lnrcnbf@spotnana.com",
                gender: UserGenderEnum.FEMALE,
                name: {
                  family1: "Nimoy",
                  family2: "",
                  given: "Leonard",
                  middle: "B",
                },
                title: UserTitleEnum.TITLE_UNKNOWN,
              },
              userBusinessInfo: {
                email: "lnrcnbf@spotnana.com",
                employeeId: "",
                legalEntityId: { id: "sguzilivnhfjnsaiyjbemgisovgcdnxh" },
                organizationId: { id: "shssphvrddsticzvyrdyarpfgtcpzlgu" },
              },
              userOrgId: {
                organizationId: { id: "shssphvrddsticzvyrdyarpfgtcpzlgu" },
                userId: { id: "brvgrquqtnxwpvunryclvevmdrftccqa" },
              },
              persona: TravelerPersonaEnum.RELATIVE,
              isActive: false,
            },
          },
        ],
        paymentInfos: [
          {
            card: { number: "XXXXX4321" },
          },
        ],
        bookingHistory: [
          {
            bookerInfo: {
              name: "kxohfsw",
              email: "kxohfsw@spotnana.com",
              role: BookerInfoRoleEnum.AGENT,
              tmcName: "Spotnana Technology",
            },
            bookingInfo: {
              updatedDateTime: { iso8601: "2022-05-18T09:00:59.578624" },
              status: BookingInfoStatusEnum.BOOKED,
            },
          },
        ],
      },
    ],
    tripStatus: TripDetailsResponseTripStatusEnum.CONFIRMED,
  };
};

export const wrapTripDetailsPnrWithMultipleTravelersResponse = (
  tripResp: TripDetailsResponse,
  ctx: IContext,
): TMCSpotnanaTripDetailsSyncSQSMsg => {
  return {
    pnrInfo: tripResp.pnrs[0],
    entityType: EntityType.trips,
    actualTotalAmount: 123,
    externalOrgID: "340d3e40-e9bf-469b-906b-4b29e17dcbd3",
    orgID: ctx.user.orgID,
    tmcName: TMCName.spotnana,
    tripID: tripResp.basicTripInfo.tripId,
    // @ts-expect-error TS2322
    lastSyncDateTime: null,
  };
};

export const sampleTripDetailsMultiplePnrWithMultipleTravelers = (): TripDetailsResponse => {
  return {
    basicTripInfo: {
      tripId: "4543613451",
      tripName: "(May 29, 2022) SFO -> DXB -> BOM",
      tripDescription: "",
    },
    pnrs: [
      {
        pnrId: "9914658461",
        pnrDetails: {
          airPnr: {
            itineraryInfo: {
              legs: [
                {
                  legId: "0",
                  flights: [
                    {
                      flightId: "0",
                      flightInfo: {
                        departureDateTime: { iso8601: "2022-05-29T17:05:00" },
                        arrivalDateTime: { iso8601: "2022-05-30T19:40:00" },
                        origin: "SFO",
                        destination: "DXB",
                        marketing: { num: "226", airlineCode: "EK" },
                        operating: { num: "226", airlineCode: "EK" },
                        hiddenStops: [],
                        vendorConfirmationNumber: "PXCI2W",
                        flightCabin: FlightDetailsFlightCabinEnum.FIRST,
                        bookingCode: "",
                        flightStatus: FlightDetailsFlightStatusEnum.UNKNOWN,
                        meals: [],
                        amenities: [],
                        upas: [],
                      },
                      seats: [
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "8D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "01K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "2a",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "45C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "34C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "12B",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "43G",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "14B",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "22F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "25A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "18D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 28.76,
                              convertedAmount: 28.76,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "14D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "12C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "29C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "14C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "5D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 21.42,
                              convertedAmount: 21.42,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "9D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 3,
                              convertedAmount: 3,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "21A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 2.67,
                              convertedAmount: 2.67,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "29A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "12A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "24E",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "22A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "02F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                      ],
                    },
                  ],
                  brandName: "First",
                  utas: [],
                  validatingAirline: "",
                },
              ],
            },
            ticketInfos: [
              {
                travelerId: "0",
                ticketNumber: "1762348424855",
                issuedDateTime: { iso8601: "2022-05-18" },
                status: AirTicketStatusEnum.ISSUED,
                amount: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 591.5,
                    convertedAmount: 591.5,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
                flightCoupons: [
                  {
                    flightId: "0",
                    legId: "0",
                    status: ComSpotnanaObtMasterModelsAirFlightCouponStatusEnum.UNKNOWN,
                  },
                ],
                ancillaries: [],
                validatingAirlineCode: "EK",
                ticketExchangeInfo: {
                  originalTicketNumber: "",
                  addCollect: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isExchangeable: false,
                },
                airTicketRefundInfo: {
                  refundAmount: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isRefundable: false,
                },
              },
            ],
            paxInfos: [
              {
                travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
                numPax: 1,
                farePerPax: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 591.5,
                    convertedAmount: 591.5,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
              },
            ],
            totalFareInfo: {
              base: {
                amount: 0,
                convertedAmount: 0,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
              tax: {
                amount: 591.5,
                convertedAmount: 591.5,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
            },
          },
        },
        pnrVersion: 1,
        owningPcc: "",
        createdAt: { iso8601: "2022-05-18T09:00:58.997484Z" },
        updatedAt: { iso8601: "2022-05-18T09:00:59.582622Z" },
        bookingStatus: PnrBookingStatusEnum.COMPLETED,
        basicTripInfo: { tripId: "", tripName: "", tripDescription: "" },
        cost: { payments: [] },
        iataNumber: "",
        serviceFee: {
          fare: {
            base: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
            tax: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
          },
          ticketNumber: "",
          status: ServiceFeeStatusEnum.UNKNOWN,
        },
        travelerDetails: [
          {
            travelerId: "0",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                email: "tjmrsei@spotnana.com",
                gender: UserGenderEnum.MALE,
                name: {
                  family1: "sswllhr",
                  family2: "",
                  given: "tjmrsei",
                  middle: "",
                },
                paymentInfos: [
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                    ],
                    card: {
                      id: "3703a834-901b-4c9b-9966-76d6cd021dff",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "tjmrsei",
                      address: {
                        addressLines: ["P.O.Box 27470", "Houston"],
                        administrativeArea: "TX",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "4XXXXXXXXXXX9028",
                      cvv: "",
                      label: "",
                      expiryMonth: 1,
                      expiryYear: 2099,
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                    ],
                    card: {
                      id: "babf32bf-9c47-4ee3-adca-aeed67d82d06",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "Sarosh Waghmar",
                      address: {
                        addressLines: ["P.O.Box 27470"],
                        administrativeArea: "Texas",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "9913718577402533009",
                      expiryMonth: 9,
                      expiryYear: 2024,
                      cvv: "",
                      label: "",
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                ],
                phoneNumbers: [
                  {
                    countryCode: 1,
                    countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
                    extension: "",
                    isoCountryCode: "US",
                    italianLeadingZero: false,
                    nationalNumber: 0,
                    numberOfLeadingZeros: 0,
                    preferredDomesticCarrierCode: "",
                    rawInput: "5126585063",
                    type: PhoneNumberTypeEnum.MOBILE,
                  },
                ],
                profilePicture: {
                  data: [""],
                  dimensions: { height: 0, width: 0 },
                  url: "https://images.spotnana.com/0cc020a9-7954-4142-b28f-c6d87d4be976",
                },
                title: UserTitleEnum.MR,
              },
              userBusinessInfo: {
                email: "tjmrsei@spotnana.com",
                employeeId: "1",
                legalEntityId: { id: "bqsgvvaxqbjwibtiiudoxbhhdgorfuqy" },
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
              },
              userOrgId: {
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
                userId: { id: "ffkxlurapxespajclwgjlaxslhyupijs" },
              },
              persona: TravelerPersonaEnum.EMPLOYEE,
              isActive: false,
              tier: TravelerTierEnum.BASIC,
            },
          },
        ],
        paymentInfos: [],
        bookingHistory: [
          {
            bookerInfo: {
              name: "kxohfsw",
              email: "kxohfsw@spotnana.com",
              role: BookerInfoRoleEnum.AGENT,
              tmcName: "Spotnana Technology",
            },
            bookingInfo: {
              updatedDateTime: { iso8601: "2022-05-18T09:00:59.578624" },
              status: BookingInfoStatusEnum.BOOKED,
            },
          },
        ],
      },
      {
        pnrId: "7969228278",
        pnrDetails: {
          airPnr: {
            itineraryInfo: {
              legs: [
                {
                  legId: "0",
                  flights: [
                    {
                      flightId: "0",
                      flightInfo: {
                        departureDateTime: { iso8601: "2022-06-01T13:00:00" },
                        arrivalDateTime: { iso8601: "2022-06-01T17:45:00" },
                        origin: "DXB",
                        destination: "BOM",
                        marketing: { num: "502", airlineCode: "EK" },
                        operating: { num: "502", airlineCode: "EK" },
                        hiddenStops: [],
                        vendorConfirmationNumber: "ENL2KS",
                        flightCabin: FlightDetailsFlightCabinEnum.BUSINESS,
                        bookingCode: "",
                        flightStatus: FlightDetailsFlightStatusEnum.UNKNOWN,
                        meals: [],
                        amenities: [],
                        upas: [],
                      },
                      seats: [
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "8D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "01K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "2a",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "45C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "34C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "12B",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "43G",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "14B",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "22F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "25A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "18D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 28.76,
                              convertedAmount: 28.76,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "14D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "12C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "29C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "14C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "5D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 21.42,
                              convertedAmount: 21.42,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "9D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 3,
                              convertedAmount: 3,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "21A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 2.67,
                              convertedAmount: 2.67,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "29A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "12A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "24E",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "22A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "02F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "07K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "1",
                          ancillaryId: "1#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "07J",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                      ],
                    },
                  ],
                  brandName: "Business",
                  utas: [],
                  validatingAirline: "",
                },
              ],
            },
            ticketInfos: [
              {
                travelerId: "0",
                ticketNumber: "1762348554134",
                issuedDateTime: { iso8601: "2022-05-23" },
                status: AirTicketStatusEnum.ISSUED,
                amount: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 206.07,
                    convertedAmount: 206.07,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
                flightCoupons: [
                  {
                    flightId: "0",
                    legId: "0",
                    status: ComSpotnanaObtMasterModelsAirFlightCouponStatusEnum.UNKNOWN,
                  },
                ],
                ancillaries: [],
                validatingAirlineCode: "EK",
                ticketExchangeInfo: {
                  originalTicketNumber: "",
                  addCollect: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isExchangeable: false,
                },
                airTicketRefundInfo: {
                  refundAmount: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isRefundable: false,
                },
              },
              {
                travelerId: "1",
                ticketNumber: "1762348554135",
                issuedDateTime: { iso8601: "2022-05-23" },
                status: AirTicketStatusEnum.ISSUED,
                amount: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 206.07,
                    convertedAmount: 206.07,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
                flightCoupons: [
                  {
                    flightId: "0",
                    legId: "0",
                    status: ComSpotnanaObtMasterModelsAirFlightCouponStatusEnum.UNKNOWN,
                  },
                ],
                ancillaries: [],
                validatingAirlineCode: "EK",
                ticketExchangeInfo: {
                  originalTicketNumber: "",
                  addCollect: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isExchangeable: false,
                },
                airTicketRefundInfo: {
                  refundAmount: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isRefundable: false,
                },
              },
            ],
            paxInfos: [
              {
                travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
                numPax: 1,
                farePerPax: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 206.07,
                    convertedAmount: 206.07,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
              },
              {
                travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
                numPax: 1,
                farePerPax: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 206.07,
                    convertedAmount: 206.07,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
              },
            ],
            totalFareInfo: {
              base: {
                amount: 0,
                convertedAmount: 0,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
              tax: {
                amount: 412.14,
                convertedAmount: 412.14,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
            },
          },
        },
        pnrVersion: 1,
        owningPcc: "",
        createdAt: { iso8601: "2022-05-23T15:08:52.713554Z" },
        updatedAt: { iso8601: "2022-05-23T15:08:52.846134Z" },
        bookingStatus: PnrBookingStatusEnum.COMPLETED,
        basicTripInfo: { tripId: "", tripName: "", tripDescription: "" },
        cost: { payments: [] },
        iataNumber: "",
        serviceFee: {
          fare: {
            base: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
            tax: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
          },
          ticketNumber: "",
          status: ServiceFeeStatusEnum.UNKNOWN,
        },
        travelerDetails: [
          {
            travelerId: "0",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                email: "tjmrsei@spotnana.com",
                gender: UserGenderEnum.MALE,
                name: {
                  family1: "sswllhr",
                  family2: "",
                  given: "tjmrsei",
                  middle: "",
                },
                paymentInfos: [
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "3703a834-901b-4c9b-9966-76d6cd021dff",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "tjmrsei",
                      address: {
                        addressLines: ["P.O.Box 27470", "Houston"],
                        administrativeArea: "TX",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "4XXXXXXXXXXX9028",
                      cvv: "",
                      label: "",
                      expiryMonth: 1,
                      expiryYear: 2099,
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "babf32bf-9c47-4ee3-adca-aeed67d82d06",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "Sarosh Waghmar",
                      address: {
                        addressLines: ["P.O.Box 27470"],
                        administrativeArea: "Texas",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "9913718577402533009",
                      expiryMonth: 9,
                      expiryYear: 2024,
                      cvv: "",
                      label: "",
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                ],
                phoneNumbers: [
                  {
                    countryCode: 1,
                    countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
                    extension: "",
                    isoCountryCode: "US",
                    italianLeadingZero: false,
                    nationalNumber: 0,
                    numberOfLeadingZeros: 0,
                    preferredDomesticCarrierCode: "",
                    rawInput: "5126585063",
                    type: PhoneNumberTypeEnum.MOBILE,
                  },
                ],
                profilePicture: {
                  data: [""],
                  dimensions: { height: 0, width: 0 },
                  url: "https://images.spotnana.com/0cc020a9-7954-4142-b28f-c6d87d4be976",
                },
                title: UserTitleEnum.MR,
              },
              userBusinessInfo: {
                email: "tjmrsei@spotnana.com",
                employeeId: "1",
                legalEntityId: { id: "bqsgvvaxqbjwibtiiudoxbhhdgorfuqy" },
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
              },
              userOrgId: {
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
                userId: { id: "ffkxlurapxespajclwgjlaxslhyupijs" },
              },
              persona: TravelerPersonaEnum.EMPLOYEE,
              isActive: false,
              tier: TravelerTierEnum.BASIC,
            },
          },
          {
            travelerId: "1",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                email: "iaiflpv@spotnana.com",
                gender: UserGenderEnum.FEMALE,
                name: {
                  family1: "efjyhwf",
                  family2: "",
                  given: "iaiflpv",
                  middle: "",
                },
                paymentInfos: [
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "032ff265-7418-4cd3-9e00-4b0c2bec3cf0",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "iaiflpv",
                      address: {
                        addressLines: ["12 Greenway Plaza"],
                        administrativeArea: "Texas",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77046",
                        regionCode: "US",
                      },
                      number: "4XXXXXXXXXXX6965",
                      cvv: "",
                      label: "",
                      expiryMonth: 1,
                      expiryYear: 2099,
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                ],
                phoneNumbers: [
                  {
                    countryCode: 1,
                    countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
                    extension: "",
                    isoCountryCode: "US",
                    italianLeadingZero: false,
                    nationalNumber: 0,
                    numberOfLeadingZeros: 0,
                    preferredDomesticCarrierCode: "",
                    rawInput: "5126585063",
                    type: PhoneNumberTypeEnum.MOBILE,
                  },
                ],
                title: UserTitleEnum.MS,
              },
              userBusinessInfo: {
                email: "iaiflpv@spotnana.com",
                employeeId: "",
                legalEntityId: { id: "oukhwktedovwegcvqvstqpymkywdfvto" },
                organizationId: { id: "biujvugzbjsrdqsqlfsbhueshqhruvth" },
              },
              userOrgId: {
                organizationId: { id: "biujvugzbjsrdqsqlfsbhueshqhruvth" },
                userId: { id: "qnkjbeuvrdzmbwuakaliamslxjuketdd" },
              },
              persona: TravelerPersonaEnum.RELATIVE,
              isActive: false,
              tier: TravelerTierEnum.BASIC,
            },
          },
        ],
        paymentInfos: [],
        bookingHistory: [
          {
            bookerInfo: {
              name: "brbbysd",
              email: "brbbysd@spotnana.com",
              role: BookerInfoRoleEnum.AGENT,
              tmcName: "Spotnana Technology",
            },
            bookingInfo: {
              updatedDateTime: { iso8601: "2022-05-23T15:08:52.843304" },
              status: BookingInfoStatusEnum.BOOKED,
            },
          },
        ],
      },
      {
        pnrId: "7889616898",
        pnrDetails: {
          airPnr: {
            itineraryInfo: {
              legs: [
                {
                  legId: "0",
                  flights: [
                    {
                      flightId: "0",
                      flightInfo: {
                        departureDateTime: { iso8601: "2022-06-01T21:55:00" },
                        arrivalDateTime: { iso8601: "2022-06-02T02:30:00" },
                        origin: "DXB",
                        destination: "BOM",
                        marketing: { num: "500", airlineCode: "EK" },
                        operating: { num: "500", airlineCode: "EK" },
                        hiddenStops: [],
                        vendorConfirmationNumber: "NRUDSF",
                        flightCabin: FlightDetailsFlightCabinEnum.FIRST,
                        bookingCode: "",
                        flightStatus: FlightDetailsFlightStatusEnum.CANCELLED,
                        meals: [],
                        amenities: [],
                        upas: [],
                      },
                      seats: [
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "8D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "01K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "2a",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "45C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "34C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "12B",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "43G",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "14B",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "22F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "25A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "18D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 28.76,
                              convertedAmount: 28.76,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "14D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "12C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "29C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "14C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "5D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 21.42,
                              convertedAmount: 21.42,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "9D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 3,
                              convertedAmount: 3,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "21A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 2.67,
                              convertedAmount: 2.67,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "29A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "12A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "24E",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "22A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "02F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "07K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "1",
                          ancillaryId: "1#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "07J",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "01K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                      ],
                    },
                  ],
                  brandName: "First",
                  utas: [],
                  validatingAirline: "",
                },
              ],
            },
            ticketInfos: [],
            paxInfos: [
              {
                travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
                numPax: 1,
                farePerPax: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 207,
                    convertedAmount: 207,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
              },
            ],
            totalFareInfo: {
              base: {
                amount: 0,
                convertedAmount: 0,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
              tax: {
                amount: 207,
                convertedAmount: 207,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
            },
          },
        },
        pnrVersion: 2,
        owningPcc: "",
        createdAt: { iso8601: "2022-05-18T09:03:39.821976Z" },
        updatedAt: { iso8601: "2022-05-23T14:47:23.157074Z" },
        bookingStatus: PnrBookingStatusEnum.CANCELLED,
        basicTripInfo: { tripId: "", tripName: "", tripDescription: "" },
        cost: { payments: [] },
        iataNumber: "",
        serviceFee: {
          fare: {
            base: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
            tax: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
          },
          ticketNumber: "",
          status: ServiceFeeStatusEnum.UNKNOWN,
        },
        travelerDetails: [
          {
            travelerId: "0",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                email: "tjmrsei@spotnana.com",
                gender: UserGenderEnum.MALE,
                name: {
                  family1: "sswllhr",
                  family2: "",
                  given: "tjmrsei",
                  middle: "",
                },
                paymentInfos: [
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "3703a834-901b-4c9b-9966-76d6cd021dff",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "tjmrsei",
                      address: {
                        addressLines: ["P.O.Box 27470", "Houston"],
                        administrativeArea: "TX",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "4XXXXXXXXXXX9028",
                      cvv: "",
                      label: "",
                      expiryMonth: 1,
                      expiryYear: 2099,
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "babf32bf-9c47-4ee3-adca-aeed67d82d06",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "Sarosh Waghmar",
                      address: {
                        addressLines: ["P.O.Box 27470"],
                        administrativeArea: "Texas",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "9913718577402533009",
                      expiryMonth: 9,
                      expiryYear: 2024,
                      cvv: "",
                      label: "",
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                ],
                phoneNumbers: [
                  {
                    countryCode: 1,
                    countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
                    extension: "",
                    isoCountryCode: "US",
                    italianLeadingZero: false,
                    nationalNumber: 0,
                    numberOfLeadingZeros: 0,
                    preferredDomesticCarrierCode: "",
                    rawInput: "5126585063",
                    type: PhoneNumberTypeEnum.MOBILE,
                  },
                ],
                profilePicture: {
                  data: [""],
                  dimensions: { height: 0, width: 0 },
                  url: "https://images.spotnana.com/0cc020a9-7954-4142-b28f-c6d87d4be976",
                },
                title: UserTitleEnum.MR,
              },
              userBusinessInfo: {
                email: "tjmrsei@spotnana.com",
                employeeId: "1",
                legalEntityId: { id: "bqsgvvaxqbjwibtiiudoxbhhdgorfuqy" },
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
              },
              userOrgId: {
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
                userId: { id: "ffkxlurapxespajclwgjlaxslhyupijs" },
              },
              persona: TravelerPersonaEnum.EMPLOYEE,
              isActive: false,
              tier: TravelerTierEnum.BASIC,
            },
          },
        ],
        paymentInfos: [],
        bookingHistory: [
          {
            bookerInfo: {
              name: "kxohfsw",
              email: "kxohfsw@spotnana.com",
              role: BookerInfoRoleEnum.AGENT,
              tmcName: "Spotnana Technology",
            },
            bookingInfo: {
              updatedDateTime: { iso8601: "2022-05-23T14:47:23.153528" },
              status: BookingInfoStatusEnum.CANCELLED,
            },
          },
          {
            bookerInfo: {
              name: "kxohfsw",
              email: "kxohfsw@spotnana.com",
              role: BookerInfoRoleEnum.AGENT,
              tmcName: "Spotnana Technology",
            },
            bookingInfo: {
              updatedDateTime: { iso8601: "2022-05-18T09:03:39.983507" },
              status: BookingInfoStatusEnum.BOOKED,
            },
          },
        ],
      },
      {
        pnrId: "5971217275",
        pnrDetails: {
          airPnr: {
            itineraryInfo: {
              legs: [
                {
                  legId: "0",
                  flights: [
                    {
                      flightId: "0",
                      flightInfo: {
                        departureDateTime: { iso8601: "2022-06-14T09:10:00" },
                        arrivalDateTime: { iso8601: "2022-06-14T14:00:00" },
                        origin: "DXB",
                        destination: "SFO",
                        marketing: { num: "225", airlineCode: "EK" },
                        operating: { num: "225", airlineCode: "EK" },
                        hiddenStops: [],
                        vendorConfirmationNumber: "H4HZ7B",
                        flightCabin: FlightDetailsFlightCabinEnum.FIRST,
                        bookingCode: "",
                        flightStatus: FlightDetailsFlightStatusEnum.UNKNOWN,
                        meals: [],
                        amenities: [],
                        upas: [],
                      },
                      seats: [
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "8D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "01K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "2a",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "45C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "34C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "12B",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "43G",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "14B",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "22F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "25A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "18D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 28.76,
                              convertedAmount: 28.76,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "14D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "12C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "29C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "14C",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "5D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 21.42,
                              convertedAmount: 21.42,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "9D",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 3,
                              convertedAmount: 3,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "21A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 2.67,
                              convertedAmount: 2.67,
                              convertedCurrency: "USD",
                              currencyCode: "USD",
                            },
                            number: "29A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "12A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "24E",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.CONFIRMED,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "22A",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "02F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "07K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "1",
                          ancillaryId: "1#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "07J",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "01K",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "0",
                          ancillaryId: "0#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "02E",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                        {
                          travelerId: "1",
                          ancillaryId: "1#0",
                          seatInfo: {
                            amount: {
                              amount: 0,
                              convertedAmount: 0,
                              convertedCurrency: "",
                              currencyCode: "",
                            },
                            number: "02F",
                            flightSeatStatus: SeatInfoFlightSeatStatusEnum.UNKNOWN,
                          },
                        },
                      ],
                    },
                  ],
                  brandName: "First",
                  utas: [],
                  validatingAirline: "",
                },
              ],
            },
            ticketInfos: [
              {
                travelerId: "0",
                ticketNumber: "1762347744030",
                issuedDateTime: { iso8601: "2022-05-23" },
                status: AirTicketStatusEnum.ISSUED,
                amount: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 629.77,
                    convertedAmount: 629.77,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
                flightCoupons: [
                  {
                    flightId: "0",
                    legId: "0",
                    status: ComSpotnanaObtMasterModelsAirFlightCouponStatusEnum.UNKNOWN,
                  },
                ],
                ancillaries: [],
                validatingAirlineCode: "EK",
                ticketExchangeInfo: {
                  originalTicketNumber: "",
                  addCollect: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isExchangeable: false,
                },
                airTicketRefundInfo: {
                  refundAmount: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isRefundable: false,
                },
              },
              {
                travelerId: "1",
                ticketNumber: "1762347744031",
                issuedDateTime: { iso8601: "2022-05-23" },
                status: AirTicketStatusEnum.ISSUED,
                amount: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 629.77,
                    convertedAmount: 629.77,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
                flightCoupons: [
                  {
                    flightId: "0",
                    legId: "0",
                    status: ComSpotnanaObtMasterModelsAirFlightCouponStatusEnum.UNKNOWN,
                  },
                ],
                ancillaries: [],
                validatingAirlineCode: "EK",
                ticketExchangeInfo: {
                  originalTicketNumber: "",
                  addCollect: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isExchangeable: false,
                },
                airTicketRefundInfo: {
                  refundAmount: {
                    base: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    tax: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                  },
                  penalty: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "",
                    currencyCode: "",
                  },
                  isRefundable: false,
                },
              },
            ],
            paxInfos: [
              {
                travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
                numPax: 1,
                farePerPax: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 629.77,
                    convertedAmount: 629.77,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
              },
              {
                travelerType: AirTravelerTypePaxInfosTravelerTypeEnum.ADULT,
                numPax: 1,
                farePerPax: {
                  base: {
                    amount: 0,
                    convertedAmount: 0,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 629.77,
                    convertedAmount: 629.77,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                },
              },
            ],
            totalFareInfo: {
              base: {
                amount: 0,
                convertedAmount: 0,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
              tax: {
                amount: 1259.54,
                convertedAmount: 1259.54,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
            },
          },
        },
        pnrVersion: 1,
        owningPcc: "",
        createdAt: { iso8601: "2022-05-23T15:14:12.24737Z" },
        updatedAt: { iso8601: "2022-05-23T15:14:12.347781Z" },
        bookingStatus: PnrBookingStatusEnum.CONFIRMED,
        basicTripInfo: { tripId: "", tripName: "", tripDescription: "" },
        cost: { payments: [] },
        iataNumber: "",
        serviceFee: {
          fare: {
            base: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
            tax: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
          },
          ticketNumber: "",
          status: ServiceFeeStatusEnum.UNKNOWN,
        },
        travelerDetails: [
          {
            travelerId: "0",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                email: "tjmrsei@spotnana.com",
                gender: UserGenderEnum.MALE,
                name: {
                  family1: "sswllhr",
                  family2: "",
                  given: "tjmrsei",
                  middle: "",
                },
                paymentInfos: [
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "3703a834-901b-4c9b-9966-76d6cd021dff",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "tjmrsei",
                      address: {
                        addressLines: ["P.O.Box 27470", "Houston"],
                        administrativeArea: "TX",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "4XXXXXXXXXXX9028",
                      cvv: "",
                      label: "",
                      expiryMonth: 1,
                      expiryYear: 2099,
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "babf32bf-9c47-4ee3-adca-aeed67d82d06",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "Sarosh Waghmar",
                      address: {
                        addressLines: ["P.O.Box 27470"],
                        administrativeArea: "Texas",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "9913718577402533009",
                      expiryMonth: 9,
                      expiryYear: 2024,
                      cvv: "",
                      label: "",
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                ],
                phoneNumbers: [
                  {
                    countryCode: 1,
                    countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
                    extension: "",
                    isoCountryCode: "US",
                    italianLeadingZero: false,
                    nationalNumber: 0,
                    numberOfLeadingZeros: 0,
                    preferredDomesticCarrierCode: "",
                    rawInput: "5126585063",
                    type: PhoneNumberTypeEnum.MOBILE,
                  },
                ],
                profilePicture: {
                  data: [""],
                  dimensions: { height: 0, width: 0 },
                  url: "https://images.spotnana.com/0cc020a9-7954-4142-b28f-c6d87d4be976",
                },
                title: UserTitleEnum.MR,
              },
              userBusinessInfo: {
                email: "tjmrsei@spotnana.com",
                employeeId: "1",
                legalEntityId: { id: "bqsgvvaxqbjwibtiiudoxbhhdgorfuqy" },
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
              },
              userOrgId: {
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
                userId: { id: "ffkxlurapxespajclwgjlaxslhyupijs" },
              },
              persona: TravelerPersonaEnum.EMPLOYEE,
              isActive: false,
              tier: TravelerTierEnum.BASIC,
            },
          },
          {
            travelerId: "1",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                email: "iaiflpv@spotnana.com",
                gender: UserGenderEnum.FEMALE,
                name: {
                  family1: "efjyhwf",
                  family2: "",
                  given: "iaiflpv",
                  middle: "",
                },
                paymentInfos: [
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "032ff265-7418-4cd3-9e00-4b0c2bec3cf0",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "iaiflpv",
                      address: {
                        addressLines: ["12 Greenway Plaza"],
                        administrativeArea: "Texas",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77046",
                        regionCode: "US",
                      },
                      number: "4XXXXXXXXXXX6965",
                      cvv: "",
                      label: "",
                      expiryMonth: 1,
                      expiryYear: 2099,
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                ],
                phoneNumbers: [
                  {
                    countryCode: 1,
                    countryCodeSource: PhoneNumberCountryCodeSourceEnum.UNSPECIFIED,
                    extension: "",
                    isoCountryCode: "US",
                    italianLeadingZero: false,
                    nationalNumber: 0,
                    numberOfLeadingZeros: 0,
                    preferredDomesticCarrierCode: "",
                    rawInput: "5126585063",
                    type: PhoneNumberTypeEnum.MOBILE,
                  },
                ],
                title: UserTitleEnum.MS,
              },
              userBusinessInfo: {
                email: "iaiflpv@spotnana.com",
                employeeId: "",
                legalEntityId: { id: "oukhwktedovwegcvqvstqpymkywdfvto" },
                organizationId: { id: "biujvugzbjsrdqsqlfsbhueshqhruvth" },
              },
              userOrgId: {
                organizationId: { id: "biujvugzbjsrdqsqlfsbhueshqhruvth" },
                userId: { id: "qnkjbeuvrdzmbwuakaliamslxjuketdd" },
              },
              persona: TravelerPersonaEnum.RELATIVE,
              isActive: false,
              tier: TravelerTierEnum.BASIC,
            },
          },
        ],
        paymentInfos: [],
        bookingHistory: [
          {
            bookerInfo: {
              name: "brbbysd",
              email: "brbbysd@spotnana.com",
              role: BookerInfoRoleEnum.AGENT,
              tmcName: "Spotnana Technology",
            },
            bookingInfo: {
              updatedDateTime: { iso8601: "2022-05-23T15:14:12.345101" },
              status: BookingInfoStatusEnum.BOOKED,
            },
          },
        ],
      },
      {
        pnrId: "6328839897",
        pnrDetails: {
          hotelPnr: {
            hotelInfo: {
              address: {
                addressLines: ["60 Thompson Street"],
                locality: "New York",
                locationCode: "EWR",
                postalCode: "10012",
                continentCode: "NA",
                regionCode: "US",
                timezone: "America/New_York",
              },
              coordinates: { latitude: 40.724061, longitude: -74.003299 },
              hotelId: "111874",
              name: "SIXTY SOHO",
              phone: ["1-212-431-0400"],
              fax: ["1-212-431-0200"],
              email: [],
              starRating: 4.5,
              hotelChainCode: "SK",
              hotelAmenities: [
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.WHEELCHAIR_ACCESS,
                  additionalInfo: "Wheelchair access",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.MEAL_PLAN_AVAILABLE,
                  additionalInfo: "Meal plan available",
                  isComplimentary: false,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.LOUNGES_BARS,
                  additionalInfo: "Lounges/bars",
                  isComplimentary: false,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.NON_SMOKING_ROOMS_GENERIC,
                  additionalInfo: "Non-smoking rooms (generic)",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.STAY_SAFE,
                  additionalInfo: "Stay Safe",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.ROOMS_WITH_BALCONY,
                  additionalInfo: "Rooms with Balcony",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.FAMILY_ROOM,
                  additionalInfo: "Family Room",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.ACCESSIBLE_ROOMS,
                  additionalInfo: "ADA accessible",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.HIGH_SPEED_INTERNET_ACCESS,
                  additionalInfo: "High speed internet access",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.INTERIOR_CORRIDORS,
                  additionalInfo: "Interior corridors",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.MEETING_ROOMS,
                  additionalInfo: "Meeting rooms",
                  isComplimentary: false,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.HYPOALLERGENIC_ROOMS,
                  additionalInfo: "Hypoallergenic rooms",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.SMOKE_FREE_PROPERTY,
                  additionalInfo: "Smoke-free property",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType:
                    HotelAmenityHotelAmenityTypeEnum.WATER_PURIFICATION_SYSTEM_IN_USE,
                  additionalInfo: "Water purification system in use",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.GAME_ROOM,
                  additionalInfo: "Game room",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.HEALTH_CLUB,
                  additionalInfo: "Health club",
                  isComplimentary: true,
                },
                {
                  hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.RESTAURANT,
                  additionalInfo: "Restaurant",
                  isComplimentary: true,
                },
              ],
            },
            reservationInfo: {
              bookingInfo: {
                checkInTime: { iso8601: "15:00" },
                checkOutTime: { iso8601: "12:00" },
                checkInDate: { iso8601: "2022-06-20" },
                checkOutDate: { iso8601: "2022-06-23" },
                GuestOccupancies: [
                  {
                    numberOfAdults: 1,
                    numberOfChildren: 0,
                    ageOfChildren: [],
                  },
                ],
                numberOfRooms: 1,
                vendorConfirmationNumber: "59791SE086222",
              },
              roomInfos: [
                {
                  bedInfos: [{ bedCount: 1, bedType: BedInfoBedTypeEnum.QUEEN }],
                  cancellationPolicy: {
                    refundable: HotelCancellationPolicyRefundableEnum.TRUE,
                    terms: [
                      {
                        deadline: {
                          deadlineDurationBeforeArrival: { iso8601: "P1D" },
                        },
                        penalty: {},
                      },
                    ],
                  },
                  displayName: "Superior Deluxe Queen Room",
                  roomRateInfo: {
                    nightlyRate: [
                      {
                        base: {
                          amount: 477.39,
                          convertedAmount: 477.39,
                          convertedCurrency: "USD",
                          currencyCode: "USD",
                        },
                        tax: {
                          amount: 80.69,
                          convertedAmount: 80.69,
                          convertedCurrency: "USD",
                          currencyCode: "USD",
                        },
                        roomFees: [],
                        commission: {
                          amount: {
                            amount: 0,
                            convertedAmount: 0,
                            convertedCurrency: "",
                            currencyCode: "",
                          },
                          commissionPercent: 0,
                        },
                        taxBreakdown: [],
                      },
                      {
                        base: {
                          amount: 518.61,
                          convertedAmount: 518.61,
                          convertedCurrency: "USD",
                          currencyCode: "USD",
                        },
                        tax: {
                          amount: 80.69,
                          convertedAmount: 80.69,
                          convertedCurrency: "USD",
                          currencyCode: "USD",
                        },
                        roomFees: [],
                        commission: {
                          amount: {
                            amount: 0,
                            convertedAmount: 0,
                            convertedCurrency: "",
                            currencyCode: "",
                          },
                          commissionPercent: 0,
                        },
                        taxBreakdown: [],
                      },
                      {
                        base: {
                          amount: 518.61,
                          convertedAmount: 518.61,
                          convertedCurrency: "USD",
                          currencyCode: "USD",
                        },
                        tax: {
                          amount: 80.69,
                          convertedAmount: 80.69,
                          convertedCurrency: "USD",
                          currencyCode: "USD",
                        },
                        roomFees: [],
                        commission: {
                          amount: {
                            amount: 0,
                            convertedAmount: 0,
                            convertedCurrency: "",
                            currencyCode: "",
                          },
                          commissionPercent: 0,
                        },
                        taxBreakdown: [],
                      },
                    ],
                    totalRate: {
                      base: {
                        amount: 1514.61,
                        convertedAmount: 1514.61,
                        convertedCurrency: "USD",
                        currencyCode: "USD",
                      },
                      tax: {
                        amount: 242.07,
                        convertedAmount: 242.07,
                        convertedCurrency: "USD",
                        currencyCode: "USD",
                      },
                      roomFees: [
                        {
                          amount: {
                            amount: 0,
                            convertedAmount: 0,
                            convertedCurrency: "USD",
                            currencyCode: "USD",
                          },
                          feeType: RoomFeeFeeTypeEnum.UNKNOWN,
                        },
                      ],
                      commission: {
                        amount: {
                          amount: 0,
                          convertedAmount: 0,
                          convertedCurrency: "",
                          currencyCode: "",
                        },
                        commissionPercent: 0,
                      },
                      taxBreakdown: [
                        {
                          amount: {
                            amount: 134.43,
                            convertedAmount: 134.43,
                            convertedCurrency: "USD",
                            currencyCode: "USD",
                          },
                          taxCode: "STATE",
                        },
                        {
                          amount: {
                            amount: 4.5,
                            convertedAmount: 4.5,
                            convertedCurrency: "USD",
                            currencyCode: "USD",
                          },
                          taxCode: "TOURISM",
                        },
                        {
                          amount: {
                            amount: 97.14,
                            convertedAmount: 97.14,
                            convertedCurrency: "USD",
                            currencyCode: "USD",
                          },
                          taxCode: "CITY",
                        },
                        {
                          amount: {
                            amount: 6,
                            convertedAmount: 6,
                            convertedCurrency: "USD",
                            currencyCode: "USD",
                          },
                          taxCode: "OCCUPANCY",
                        },
                      ],
                    },
                    rateSource: RoomRateInfoRateSourceEnum.SABRE,
                    rateType: RoomRateInfoRateTypeEnum.PUBLISHED,
                    ratePlanName: "",
                    isCvvRequired: false,
                  },
                  roomClasses: [HotelRoomRoomClassesEnum.SUPERIOR, HotelRoomRoomClassesEnum.DELUXE],
                  roomType: HotelRoomRoomTypeEnum.ROOM,
                  roomDescription: "Superior Deluxe Room",
                  hotelRoomMeals: {
                    mealsIncluded: [],
                    mealType: HotelRoomMealsMealTypeEnum.UNKNOWN,
                  },
                  roomAmenities: [
                    {
                      additionalInfo: "",
                      isComplimentary: true,
                      roomAmenityType:
                        RoomAmenitiyRoomAmenityTypeEnum.HIGHDEFINITIONHDFLATPANELTELEVISION32INCHESORGREATER,
                    },
                    {
                      additionalInfo: "",
                      isComplimentary: true,
                      roomAmenityType: RoomAmenitiyRoomAmenityTypeEnum.MINIBAR,
                    },
                    {
                      additionalInfo: "",
                      isComplimentary: true,
                      roomAmenityType: RoomAmenitiyRoomAmenityTypeEnum.MARBLE_BATHROOM,
                    },
                    {
                      additionalInfo: "",
                      isComplimentary: true,
                      roomAmenityType: RoomAmenitiyRoomAmenityTypeEnum.COLOR_TELEVISION,
                    },
                    {
                      additionalInfo: "",
                      isComplimentary: true,
                      roomAmenityType: RoomAmenitiyRoomAmenityTypeEnum.WIDESCREEN_TV,
                    },
                    {
                      additionalInfo: "",
                      isComplimentary: true,
                      roomAmenityType: RoomAmenitiyRoomAmenityTypeEnum.IPOD_DOCKING_STATION,
                    },
                    {
                      additionalInfo: "",
                      isComplimentary: true,
                      roomAmenityType: RoomAmenitiyRoomAmenityTypeEnum.COFFEE_TEA_MAKER,
                    },
                  ],
                },
              ],
            },
          },
        },
        pnrVersion: 7,
        owningPcc: "LA5K",
        createdAt: { iso8601: "2022-05-26T18:55:26.833243Z" },
        updatedAt: { iso8601: "2022-05-26T19:00:59.766428Z" },
        bookingStatus: PnrBookingStatusEnum.CANCELLED,
        basicTripInfo: { tripId: "", tripName: "", tripDescription: "" },
        cost: { payments: [] },
        iataNumber: "45526666",
        serviceFee: {
          fare: {
            base: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
            tax: {
              amount: 0,
              convertedAmount: 0,
              convertedCurrency: "",
              currencyCode: "",
            },
          },
          ticketNumber: "",
          status: ServiceFeeStatusEnum.UNKNOWN,
        },
        travelerDetails: [
          {
            travelerId: "0",
            persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
            travelerInfo: {
              user: {
                email: "tjmrsei@spotnana.com",
                gender: UserGenderEnum.UNSPECIFIED,
                name: {
                  family1: "sswllhr",
                  family2: "",
                  given: "tjmrsei",
                  middle: "",
                },
                paymentInfos: [
                  {
                    applicableTo: [
                      PaymentInfoApplicableToEnum.AIR,
                      PaymentInfoApplicableToEnum.HOTEL,
                      PaymentInfoApplicableToEnum.CAR,
                      PaymentInfoApplicableToEnum.RAIL,
                    ],
                    card: {
                      id: "babf32bf-9c47-4ee3-adca-aeed67d82d06",
                      type: CardTypeEnum.CREDIT,
                      company: CardCompanyEnum.AMEX,
                      name: "tjmrsei",
                      address: {
                        addressLines: ["P.O.Box 27470"],
                        administrativeArea: "Texas",
                        description: "Billing Address",
                        locality: "Houston",
                        postalCode: "77227",
                        regionCode: "US",
                      },
                      number: "4XXXXXXXXXXX3760",
                      cvv: "",
                      label: "",
                      expiryMonth: 1,
                      expiryYear: 2099,
                    },
                    accessType: PaymentInfoAccessTypeEnum.PERSONAL,
                  },
                ],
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
                    rawInput: "5126585063",
                    type: PhoneNumberTypeEnum.MOBILE,
                  },
                ],
                profilePicture: {
                  data: [""],
                  dimensions: { height: 0, width: 0 },
                  url: "https://images.spotnana.com/0cc020a9-7954-4142-b28f-c6d87d4be976",
                },
                title: UserTitleEnum.TITLE_UNKNOWN,
              },
              userBusinessInfo: {
                email: "tjmrsei@spotnana.com",
                employeeId: "1",
                legalEntityId: { id: "bqsgvvaxqbjwibtiiudoxbhhdgorfuqy" },
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
              },
              userOrgId: {
                organizationId: { id: "wluwlgoopjtvburzycnxqqzhpomitopc" },
                userId: { id: "ffkxlurapxespajclwgjlaxslhyupijs" },
              },
              persona: TravelerPersonaEnum.EMPLOYEE,
              isActive: false,
              tier: TravelerTierEnum.BASIC,
            },
          },
        ],
        paymentInfos: [],
        bookingHistory: [
          {
            bookerInfo: {
              name: "goyvgdy",
              email: "goyvgdy@spotnana.com",
              role: BookerInfoRoleEnum.TRAVEL_MANAGER,
              tmcName: "Spotnana Technology",
            },
            bookingInfo: {
              updatedDateTime: { iso8601: "2022-05-26T18:56:02.377325" },
              status: BookingInfoStatusEnum.CANCELLED,
            },
          },
          {
            bookerInfo: {
              name: "goyvgdy",
              email: "goyvgdy@spotnana.com",
              role: BookerInfoRoleEnum.TRAVEL_MANAGER,
              tmcName: "Spotnana Technology",
            },
            bookingInfo: {
              updatedDateTime: { iso8601: "2022-05-26T18:55:26.763247" },
              status: BookingInfoStatusEnum.BOOKED,
            },
          },
        ],
      },
    ],
    tripStatus: TripDetailsResponseTripStatusEnum.CONFIRMED,
  };
};

export const airPnr = (): Pnr => fake.travel.spotnana.pnr({}, "air");

export const carPnr = (): Pnr => ({
  pnrId: "2738692587",
  pnrDetails: {
    carPnr: {
      carDetails: {
        carId: "EgRDQ0FSGgJBUSICWkQqCgoDQVVTEgNBVVMyCgoDQVVTEgNBVVM=",
        carSpecCode: CarDetailsCarSpecCodeEnum.COMPACT,
        carTypeCode: "CCAR",
        carTransmission: CarDetailsCarTransmissionEnum.AUTO_UNSPECIFIED_DRIVE,
        displayName: "Compact",
        carVendor: { code: "ZD", name: "BUDGET" },
        imageGroups: [
          {
            caption: "",
            images: [
              {
                data: [""],
                dimensions: { height: 100, width: 150 },
                url: "http://vcmp-cars.sabre.com/image/upload/f_auto,q_auto:best,t_vcmp_thumb/car/i/52093/vp2hgqenygv2hpxynkgs.jpg",
              },
              {
                data: [""],
                dimensions: { height: 200, width: 200 },
                url: "http://vcmp-cars.sabre.com/image/upload/f_auto,q_auto:best,t_vcmp_small/car/i/52093/vp2hgqenygv2hpxynkgs.jpg",
              },
              {
                data: [""],
                dimensions: { height: 800, width: 800 },
                url: "http://vcmp-cars.sabre.com/image/upload/f_auto,q_auto:best,t_vcmp_large/car/i/52093/vp2hgqenygv2hpxynkgs.jpg",
              },
            ],
          },
        ],
        carAmenities: {
          numDoors: 0,
          numLargeBags: 1,
          numSeatBelts: 5,
          numSeats: 0,
          numSmallBags: 2,
        },
      },
      carReservationDetails: {
        vendorConfirmationId: "10260617US3",
        numCars: 1,
        pickupDetails: {
          pickupDateTime: { iso8601: "2022-07-18T09:45-05:00" },
          pickupLocation: {
            address: {
              addressLines: ["3819 PRESIDENTIAL BLVD"],
              administrativeArea: "TX",
              locality: "AUSTIN",
              locationCode: "AUS",
              postalCode: "78719-3016",
              continentCode: "NA",
              regionCode: "US",
              timezone: "America/Chicago",
            },
            coordinates: {
              latitude: 30.204865,
              longitude: -97.663068,
            },
            counterLocation: CarLocationDetailsCounterLocationEnum.IN_TERMINAL,
            operatingSchedule: {
              interval: {
                min: { iso8601: "2022-07-18T08:00" },
                max: { iso8601: "2022-07-18T23:00" },
              },
            },
          },
        },
        dropOffDetails: {
          dropOffDateTime: { iso8601: "2022-07-19T05:30-05:00" },
          dropOffLocation: {
            address: {
              addressLines: ["3819 PRESIDENTIAL BLVD"],
              administrativeArea: "TX",
              locality: "AUSTIN",
              locationCode: "AUS",
              postalCode: "78719-3016",
              continentCode: "NA",
              regionCode: "US",
              timezone: "America/Chicago",
            },
            coordinates: {
              latitude: 30.204865,
              longitude: -97.663068,
            },
            counterLocation: CarLocationDetailsCounterLocationEnum.IN_TERMINAL,
            operatingSchedule: {
              interval: {
                min: { iso8601: "2022-07-18T08:00" },
                max: { iso8601: "2022-07-18T23:00" },
              },
            },
          },
        },
        carRateDetails: {
          rateType: CarRateDetailsRateTypeEnum.UNKNOWN,
          carRateComponents: [
            {
              componentType:
                ComSpotnanaObtMasterModelsCarRateComponentComponentTypeEnum.APPROXIMATE_TOTAL_PRICE,
              amount: {
                amount: 182.1,
                convertedAmount: 182.1,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
              mileageAllowance: { length: 0, unit: LengthUnitEnum.UNKNOWN_UNIT },
              extraMileageCharge: {
                amount: 0,
                convertedAmount: 0,
                convertedCurrency: "",
                currencyCode: "",
              },
            },
            {
              componentType:
                ComSpotnanaObtMasterModelsCarRateComponentComponentTypeEnum.MANDATORY_CHARGES_TOTAL,
              amount: {
                amount: 48.11,
                convertedAmount: 48.11,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
              mileageAllowance: { length: 0, unit: LengthUnitEnum.UNKNOWN_UNIT },
              extraMileageCharge: {
                amount: 0,
                convertedAmount: 0,
                convertedCurrency: "",
                currencyCode: "",
              },
            },
            {
              componentType:
                ComSpotnanaObtMasterModelsCarRateComponentComponentTypeEnum.BASE_RATE_TOTAL,
              amount: {
                amount: 133.99,
                convertedAmount: 133.99,
                convertedCurrency: "USD",
                currencyCode: "USD",
              },
              mileageAllowance: { length: 0, unit: LengthUnitEnum.UNKNOWN_UNIT },
              extraMileageCharge: {
                amount: 0,
                convertedAmount: 0,
                convertedCurrency: "",
                currencyCode: "",
              },
            },
          ],
          carExtras: [],
          refundable: CarRateDetailsRefundableEnum.REFUNDABLE,
          fareType: CarRateDetailsFareTypeEnum.PUBLISHED,
        },
        carCancellationPolicies: [],
        corporateId: "",
      },
    },
  },
  pnrVersion: 16,
  owningPcc: "LA5K",
  createdAt: { iso8601: "2022-05-26T20:26:30.008516Z" },
  updatedAt: { iso8601: "2022-05-26T20:33:49.010022Z" },
  bookingStatus: PnrBookingStatusEnum.CANCELLED,
  basicTripInfo: { tripId: "", tripName: "", tripDescription: "" },
  cost: { payments: [] },
  iataNumber: "45526666",
  serviceFee: {
    fare: {
      base: {
        amount: 0,
        convertedAmount: 0,
        convertedCurrency: "",
        currencyCode: "",
      },
      tax: {
        amount: 0,
        convertedAmount: 0,
        convertedCurrency: "",
        currencyCode: "",
      },
    },
    ticketNumber: "",
    status: ServiceFeeStatusEnum.UNKNOWN,
  },
  travelerDetails: [
    {
      travelerId: "0",
      persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
      travelerInfo: {
        user: {
          email: "ekokvjx@spotnana.com",
          gender: UserGenderEnum.UNSPECIFIED,
          name: {
            family1: "upfktrf",
            family2: "",
            given: "ekokvjx",
            middle: "",
          },
          paymentInfos: [
            {
              applicableTo: [],
              card: {
                id: "81ef9150-93c6-4279-a2f7-8a410f05b4cb",
                type: CardTypeEnum.UNKNOWN,
                company: CardCompanyEnum.AMEX,
                name: "ekokvjx",
                address: {
                  addressLines: ["SPOTNANA TECHNOLOGY INC\n524 BROADWAY\nNEW YORK, NY US\n10012"],
                  regionCode: "",
                },
                number: "4XXXXXXXXXXX1641",
                cvv: "",
                label: "",
                expiryMonth: 1,
                expiryYear: 2099,
              },
            },
          ],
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
              rawInput: "2149844782",
              type: PhoneNumberTypeEnum.MOBILE,
            },
          ],
          profilePicture: {
            data: [""],
            dimensions: { height: 0, width: 0 },
            url: "https://images.spotnana.com/679a700f-eb0c-42b7-82a2-c9bff70d18c9",
          },
          title: UserTitleEnum.TITLE_UNKNOWN,
        },
        userBusinessInfo: {
          email: "ekokvjx@spotnana.com",
          employeeId: "136",
          legalEntityId: { id: "drpmwyxvbgflpbqlvfejsvvyxrpcstnp" },
          managerBasicInfo: {
            userOrgId: {
              organizationId: {
                id: "tsvioncybjfvbxzinbyjloknjyhbaeem",
              },
              userId: { id: "spzhzhvhnpyajehhobsbfezxjafrcxah" },
            },
            persona: UserBasicInfoPersonaEnum.EMPLOYEE,
            email: "lrjathr@spotnana.com",
            name: {
              family1: "chnlfoz",
              family2: "",
              given: "lrjathr",
              middle: "chnlfoz",
            },
            profilePicture: {
              data: [""],
              dimensions: { height: 0, width: 0 },
              url: "https://images.spotnana.com/9e255d68-f009-4cd2-a66d-a374cfe49540",
            },
            tier: UserBasicInfoTierEnum.BASIC,
          },
          organizationId: { id: "qlzccqlhlpjuabtjsyhbhptleejyrrdl" },
        },
        userOrgId: {
          organizationId: { id: "qlzccqlhlpjuabtjsyhbhptleejyrrdl" },
          userId: { id: "zcufsbvtaimjclibwsqizkjtdwcphabw" },
        },
        persona: TravelerPersonaEnum.EMPLOYEE,
        isActive: false,
        tier: TravelerTierEnum.BASIC,
      },
    },
  ],
  paymentInfos: [
    {
      applicableTo: [],
      card: {
        id: "81ef9150-93c6-4279-a2f7-8a410f05b4cb",
        type: CardTypeEnum.UNKNOWN,
        company: CardCompanyEnum.AMEX,
        name: "ekokvjx",
        address: {
          addressLines: ["SPOTNANA TECHNOLOGY INC\n524 BROADWAY\nNEW YORK, NY US\n10012"],
          regionCode: "",
        },
        number: "4XXXXXXXXXXX1641",
        cvv: "",
        label: "",
        expiryMonth: 1,
        expiryYear: 2099,
      },
    },
  ],
  bookingHistory: [
    {
      bookerInfo: {
        name: "ekokvjx",
        email: "ekokvjx@spotnana.com",
        role: BookerInfoRoleEnum.TRAVELER,
        tmcName: "Spotnana Technology",
      },
      bookingInfo: {
        updatedDateTime: { iso8601: "2022-05-26T20:28:48.847319" },
        status: BookingInfoStatusEnum.CANCELLED,
      },
    },
    {
      bookerInfo: {
        name: "ekokvjx",
        email: "ekokvjx@spotnana.com",
        role: BookerInfoRoleEnum.TRAVELER,
        tmcName: "Spotnana Technology",
      },
      bookingInfo: {
        updatedDateTime: { iso8601: "2022-05-26T20:26:29.917954" },
        status: BookingInfoStatusEnum.BOOKED,
      },
    },
  ],
});

export const hotelPnr = (): Pnr => ({
  pnrId: "9856331574",
  pnrDetails: {
    hotelPnr: {
      hotelInfo: {
        address: {
          addressLines: ["604 Brazos St"],
          locality: "Austin",
          locationCode: "AUS",
          postalCode: "78701",
          continentCode: "NA",
          regionCode: "US",
          timezone: "America/Chicago",
        },
        coordinates: { latitude: 30.268086, longitude: -97.741319 },
        hotelId: "121223",
        name: parseMerchantNameAndLocation("THE DRISKILL- A PART OF HYATT").name,
        phone: ["1-512-439 1234"],
        fax: ["1-512-3917057"],
        email: [],
        starRating: 4.5,
        hotelChainCode: "HY",
        hotelAmenities: [
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.WHEELCHAIR_ACCESS,
            additionalInfo: "Wheelchair access",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.COMPLIMENTARY_IN_ROOM_COFFEE_OR_TEA,
            additionalInfo: "Complimentary in-room coffee or tea",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.LOUNGES_BARS,
            additionalInfo: "Lounges/bars",
            isComplimentary: false,
          },
          {
            hotelAmenityType:
              HotelAmenityHotelAmenityTypeEnum.WIRELESS_INTERNET_CONNECTION_IN_PUBLIC_AREAS,
            additionalInfo: "Wireless internet connection in public areas",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.NON_SMOKING_ROOMS_GENERIC,
            additionalInfo: "Non-smoking rooms (generic)",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.TWENTY_FOUR_HOUR_ROOM_SERVICE,
            additionalInfo: "24-hour room service",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.ECO_FRIENDLY,
            additionalInfo: "Eco Friendly",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.STAY_SAFE,
            additionalInfo: "Stay Safe",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.MINIBAR,
            additionalInfo: "Minibar",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.IN_ROOM_SAFE,
            additionalInfo: "In Room Safe",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.FAMILY_ROOM,
            additionalInfo: "Family Room",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.ROLLAWAY_ADULT,
            additionalInfo: "Rollaway adult",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.CRIB_CHARGE,
            additionalInfo: "Crib charge",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.EXTRA_PERSON,
            additionalInfo: "Extra person",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.EXHIBITION_CONVENTION_FLOOR,
            additionalInfo: "Exhibition/convention floor",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.CONCIERGE_DESK,
            additionalInfo: "Concierge desk",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.PETS_ALLOWED,
            additionalInfo: "Pets allowed",
            isComplimentary: false,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.BUSINESS_CENTER,
            additionalInfo: "Business center",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.ACCESSIBLE_ROOMS,
            additionalInfo: "ADA accessible",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.HIGH_SPEED_INTERNET_ACCESS,
            additionalInfo: "High speed internet access",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.INTERIOR_CORRIDORS,
            additionalInfo: "Interior corridors",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.HIGH_SPEED_WIRELESS,
            additionalInfo: "High speed wireless",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.MEETING_ROOMS,
            additionalInfo: "Meeting rooms",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.SMOKE_FREE_PROPERTY,
            additionalInfo: "Smoke-free property",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.WATER_PURIFICATION_SYSTEM_IN_USE,
            additionalInfo: "Water purification system in use",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.GAME_ROOM,
            additionalInfo: "Game room",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.HEALTH_CLUB,
            additionalInfo: "Health club",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.RESTAURANT,
            additionalInfo: "Restaurant",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.ROOM_SERVICE,
            additionalInfo: "Room service",
            isComplimentary: true,
          },
          {
            hotelAmenityType: HotelAmenityHotelAmenityTypeEnum.DRY_CLEANING,
            additionalInfo: "Dry cleaning",
            isComplimentary: false,
          },
        ],
      },
      reservationInfo: {
        bookingInfo: {
          checkInTime: { iso8601: "16:00" },
          checkOutTime: { iso8601: "11:00" },
          checkInDate: { iso8601: "2022-07-18" },
          checkOutDate: { iso8601: "2022-07-19" },
          GuestOccupancies: [
            {
              numberOfAdults: 1,
              numberOfChildren: 0,
              ageOfChildren: [],
            },
          ],
          numberOfRooms: 1,
          vendorConfirmationNumber: "HY0015312384",
        },
        roomInfos: [
          {
            bedInfos: [{ bedCount: 2, bedType: BedInfoBedTypeEnum.QUEEN }],
            cancellationPolicy: {
              refundable: HotelCancellationPolicyRefundableEnum.TRUE,
              terms: [
                {
                  deadline: {
                    deadlineDurationBeforeArrival: { iso8601: "PT72H" },
                  },
                  penalty: {
                    penaltyAmount: {
                      amount: 10,
                      currencyCode: "USD",
                    },
                    penaltyPercentage: 10,
                  },
                },
              ],
            },
            displayName: "Standard 2 Queen Room (Accessible)",
            roomRateInfo: {
              nightlyRate: [
                {
                  base: {
                    amount: 238,
                    convertedAmount: 238,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  tax: {
                    amount: 43.22,
                    convertedAmount: 43.22,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  roomFees: [],
                  commission: {
                    amount: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "",
                      currencyCode: "",
                    },
                    commissionPercent: 0,
                  },
                  taxBreakdown: [],
                },
              ],
              totalRate: {
                base: {
                  amount: 238,
                  convertedAmount: 238,
                  convertedCurrency: "USD",
                  currencyCode: "USD",
                },
                tax: {
                  amount: 43.22,
                  convertedAmount: 43.22,
                  convertedCurrency: "USD",
                  currencyCode: "USD",
                },
                roomFees: [
                  {
                    amount: {
                      amount: 0,
                      convertedAmount: 0,
                      convertedCurrency: "USD",
                      currencyCode: "USD",
                    },
                    feeType: RoomFeeFeeTypeEnum.UNKNOWN,
                  },
                ],
                commission: {
                  amount: {
                    amount: 23.8,
                    convertedAmount: 23.8,
                    convertedCurrency: "USD",
                    currencyCode: "USD",
                  },
                  commissionPercent: 10,
                },
                taxBreakdown: [
                  {
                    amount: {
                      amount: 2.36,
                      convertedAmount: 2.36,
                      convertedCurrency: "USD",
                      currencyCode: "USD",
                    },
                    taxCode: "RECOVERY",
                  },
                  {
                    amount: {
                      amount: 0.4,
                      convertedAmount: 0.4,
                      convertedCurrency: "USD",
                      currencyCode: "USD",
                    },
                    taxCode: "RECOVERY",
                  },
                  {
                    amount: {
                      amount: 14.28,
                      convertedAmount: 14.28,
                      convertedCurrency: "USD",
                      currencyCode: "USD",
                    },
                    taxCode: "STATE",
                  },
                  {
                    amount: {
                      amount: 26.18,
                      convertedAmount: 26.18,
                      convertedCurrency: "USD",
                      currencyCode: "USD",
                    },
                    taxCode: "CITY",
                  },
                ],
              },
              rateSource: RoomRateInfoRateSourceEnum.SABRE,
              rateType: RoomRateInfoRateTypeEnum.PUBLISHED,
              ratePlanName: "",
              isCvvRequired: false,
            },
            roomClasses: [HotelRoomRoomClassesEnum.STANDARD],
            roomType: HotelRoomRoomTypeEnum.ROOM,
            roomDescription: "Standard Room",
            hotelRoomMeals: {
              mealsIncluded: [],
              mealType: HotelRoomMealsMealTypeEnum.UNKNOWN,
            },
            roomAmenities: [
              {
                additionalInfo: "",
                isComplimentary: true,
                roomAmenityType: RoomAmenitiyRoomAmenityTypeEnum.ACCESSIBLE_ROOM,
              },
              {
                additionalInfo: "",
                isComplimentary: true,
                roomAmenityType: RoomAmenitiyRoomAmenityTypeEnum.BATHTUB,
              },
            ],
          },
        ],
      },
    },
  },
  pnrVersion: 14,
  owningPcc: "LA5K",
  createdAt: { iso8601: "2022-05-26T20:21:30.32513Z" },
  updatedAt: { iso8601: "2022-05-26T21:47:18.223647Z" },
  bookingStatus: PnrBookingStatusEnum.CANCELLED,
  basicTripInfo: { tripId: "", tripName: "", tripDescription: "" },
  cost: { payments: [] },
  iataNumber: "45526666",
  serviceFee: {
    fare: {
      base: {
        amount: 0,
        convertedAmount: 0,
        convertedCurrency: "",
        currencyCode: "",
      },
      tax: {
        amount: 0,
        convertedAmount: 0,
        convertedCurrency: "",
        currencyCode: "",
      },
    },
    ticketNumber: "",
    status: ServiceFeeStatusEnum.UNKNOWN,
  },
  travelerDetails: [
    {
      travelerId: "0",
      persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
      travelerInfo: {
        user: {
          email: "ekokvjx@spotnana.com",
          gender: UserGenderEnum.UNSPECIFIED,
          name: {
            family1: "upfktrf",
            family2: "",
            given: "ekokvjx",
            middle: "",
          },
          paymentInfos: [
            {
              applicableTo: [],
              card: {
                id: "81ef9150-93c6-4279-a2f7-8a410f05b4cb",
                type: CardTypeEnum.UNKNOWN,
                company: CardCompanyEnum.AMEX,
                name: "ekokvjx",
                address: {
                  addressLines: ["SPOTNANA TECHNOLOGY INC\n524 BROADWAY\nNEW YORK, NY US\n10012"],
                  regionCode: "",
                },
                number: "4XXXXXXXXXXX1641",
                cvv: "",
                label: "",
                expiryMonth: 1,
                expiryYear: 2099,
              },
            },
          ],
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
              rawInput: "2149844782",
              type: PhoneNumberTypeEnum.MOBILE,
            },
          ],
          profilePicture: {
            data: [""],
            dimensions: { height: 0, width: 0 },
            url: "https://images.spotnana.com/679a700f-eb0c-42b7-82a2-c9bff70d18c9",
          },
          title: UserTitleEnum.TITLE_UNKNOWN,
        },
        userBusinessInfo: {
          email: "ekokvjx@spotnana.com",
          employeeId: "136",
          legalEntityId: { id: "drpmwyxvbgflpbqlvfejsvvyxrpcstnp" },
          managerBasicInfo: {
            userOrgId: {
              organizationId: {
                id: "tsvioncybjfvbxzinbyjloknjyhbaeem",
              },
              userId: { id: "spzhzhvhnpyajehhobsbfezxjafrcxah" },
            },
            persona: UserBasicInfoPersonaEnum.EMPLOYEE,
            email: "lrjathr@spotnana.com",
            name: {
              family1: "chnlfoz",
              family2: "",
              given: "lrjathr",
              middle: "chnlfoz",
            },
            profilePicture: {
              data: [""],
              dimensions: { height: 0, width: 0 },
              url: "https://images.spotnana.com/9e255d68-f009-4cd2-a66d-a374cfe49540",
            },
            tier: UserBasicInfoTierEnum.BASIC,
          },
          organizationId: { id: "qlzccqlhlpjuabtjsyhbhptleejyrrdl" },
        },
        userOrgId: {
          organizationId: { id: "qlzccqlhlpjuabtjsyhbhptleejyrrdl" },
          userId: { id: "zcufsbvtaimjclibwsqizkjtdwcphabw" },
        },
        persona: TravelerPersonaEnum.EMPLOYEE,
        isActive: false,
        tier: TravelerTierEnum.BASIC,
      },
    },
  ],
  paymentInfos: [],
  bookingHistory: [
    {
      bookerInfo: {
        name: "ekokvjx",
        email: "ekokvjx@spotnana.com",
        role: BookerInfoRoleEnum.TRAVELER,
        tmcName: "Spotnana Technology",
      },
      bookingInfo: {
        updatedDateTime: { iso8601: "2022-05-26T21:47:16.078200" },
        status: BookingInfoStatusEnum.CANCELLED,
      },
    },
    {
      bookerInfo: {
        name: "ekokvjx",
        email: "ekokvjx@spotnana.com",
        role: BookerInfoRoleEnum.TRAVELER,
        tmcName: "Spotnana Technology",
      },
      bookingInfo: {
        updatedDateTime: { iso8601: "2022-05-26T20:21:30.247133" },
        status: BookingInfoStatusEnum.BOOKED,
      },
    },
  ],
});

const newTraveler = (idx): PnrTravelerInfo => ({
  travelerId: String(idx),
  persona: PnrTravelerInfoPersonaEnum.EMPLOYEE,
  travelerInfo: {
    user: {
      dob: { iso8601: "2007-10-20" },
      email: "lnrcnbf@spotnana.com",
      gender: UserGenderEnum.FEMALE,
      name: {
        family1: "tgfkhru",
        family2: "",
        given: "lnrcnbf",
        middle: "B",
      },
      title: UserTitleEnum.TITLE_UNKNOWN,
    },
    userBusinessInfo: {
      email: "lnrcnbf@spotnana.com",
      employeeId: "",
      legalEntityId: { id: "sguzilivnhfjnsaiyjbemgisovgcdnxh" },
      organizationId: { id: "shssphvrddsticzvyrdyarpfgtcpzlgu" },
    },
    userOrgId: {
      organizationId: { id: "shssphvrddsticzvyrdyarpfgtcpzlgu" },
      userId: { id: "brvgrquqtnxwpvunryclvevmdrftccqa" },
    },
    persona: TravelerPersonaEnum.RELATIVE,
    isActive: false,
  },
});

export const hotelPnrMultipleTravelers = (): Pnr => {
  const pnr = hotelPnr();
  pnr.travelerDetails.push(newTraveler(1));
  return pnr;
};

export const carPnrMultipleTravelers = (): Pnr => {
  const pnr = carPnr();
  pnr.travelerDetails.push(newTraveler(1));
  return pnr;
};

export const amtrakLevel2Data: IExpenseSummary = {
  amountDue: 26400,
  approvalCode: 853173,
  cardToken: "369A96D9F2",
  controlNumber: 240243,
  env: "prod",
  firstName: "MATT",
  idMatchNumber: "04HJ0ZR5ZR",
  internalTransactionNumber: "F32240243",
  last4: "6321",
  lastName: "SMITH",
  type: "Debit",
  level2Data: {
    airfare: [
      {
        flightLegs: [
          {
            arrivalTime: "15:48:00",
            carrierCode: "2V",
            departureTime: "12:50:00",
            destinationAirportCode: "BBY",
            fare: 0,
            fareBasisCode: "DOAE",
            fee: 0,
            flightNumber: "2158",
            originAirportCode: "STM",
            serviceClassCode: "KD",
            travelDate: "2023-09-11",
          },
        ],
      },
    ],
  },
  location: "WASHINGTON, DC",
  merchant: "AMTRAK .COM",
  orgID: "25c3b9d8-92b2-4ef1-9403-90851aac4467",
  postedDateTime: "2023-08-12 06:39:19",
  product: [
    {
      description: "AIRLINE FARE",
      goodsOrServices: "Goods",
      price: 264,
      quantity: 1,
      total: 264,
    },
  ],
  transactionDateTime: "2023-08-10 23:59:59",
  userID: "synthetic-user-id",
};

export const sampleLastSync = {
  body: [
    {
      ID: "ee0c10f8-2fcc-4dac-82de-053944464dc4",
      orgID: "3f0a377ba0a4a460ecb616",
      tmcName: "spotnana",
      entityType: "trips",
      lastSyncDateTime: "2022-05-10T03:24:51.078Z",
    },
  ],
};
export const basicVehicleRentalLevel2Data: IExpenseSummary = {
  controlNumber: 63000,
  cardToken: "222U24J3X7",
  last4: "7986",
  orgID: "3632ca03-0af1-4a5e-8094-4ef13fc31598",
  idMatchNumber: "04HHS8YXYZ",
  internalTransactionNumber: "F22663000",
  approvalCode: 406430,
  transactionDateTime: "2022-09-22 23:59:59",
  postedDateTime: "2022-09-23 04:56:45",
  amountDue: automationTolerances.vehicleRental.incidentalThresholdAmount,
  type: "Debit",
  product: [],
  level2Data: {
    rental: [
      {
        checkoutDate: "2022-09-19",
        customerServiceNumber: "8449130740",
        renterName: "JOHN ABACUS",
        rentalAgreementNumber: "653943105",
        returnDate: "2022-09-22",
        returnLocationID: "CMHT01",
        returnCity: "COLUMBUS",
        returnState: "OH",
        returnCountry: "USA",
        rentalClassID: "FF",
        rentalRateIndicator: RentalRateIndicator.Daily,
        rentalRate: 0,
        rentalLocationID: "CMHT01",
        rentalLocationCity: "COLUMBUS",
        rentalLocationState: "OH",
        rentalLocationCountry: "USA",
      },
    ],
  },
  merchant: "NATIONAL CAR RENTAL",
  location: "COLUMBUS, OH",
  ID: fake.cid.ID(),
  userID: fake.cid.ID(),
  firstName: "JOHNNY",
  lastName: "ABACUS",
};

export const basicAirfareLevel2Data: IExpenseSummary & { ID: string; userID: string } = {
  ID: fake.cid.ID(),
  userID: fake.cid.ID(),
  cardToken: "222U24J3X7",
  last4: "9856",
  controlNumber: 1234,
  idMatchNumber: "04C7HR8Y7Z",
  internalTransactionNumber: "T1234",
  approvalCode: 124846,
  transactionDateTime: "2019-12-03 09:20:45",
  postedDateTime: "2019-12-03 09:20:45",
  amountDue: automationTolerances.airfare.incidentalThresholdAmount,
  type: "Debit",
  product: [],
  level2Data: {
    airfare: [
      {
        passengerName: "Neville Flynn",
        ticketNumber: "00120000000087",
        totalFees: 0,
        totalFare: 5600,
        totalTaxes: 0,
        customerCode: "RANDOMNO",
        finalDestinationCity: "AUS",
        issuingCarrier: "AA",
        issueDate: "20210120",
        travelAgencyCode: "TRAVELCO",
        travelAgencyName: "TRAVEL COMPANY",
        flightLegs: [
          {
            destinationAirportCode: "BUF",
            fare: 0,
            originAirportCode: "AUS",
            travelDate: "2021-04-27",
            carrierCode: "AA",
            fee: 0,
            fareBasisCode: "V8AHZNN1/ALVI",
            stopOverCode: "O",
            serviceClassCode: "G",
            flightNumber: "748",
            arrivalTime: "12:00",
            departureTime: "23:00",
          },
          {
            destinationAirportCode: "SEA",
            fare: 0,
            originAirportCode: "BUF",
            travelDate: "0000-00-00", // intentionally bad date
            carrierCode: "AA",
            fee: 0,
            fareBasisCode: "V8AHZNN1/ALVI",
            stopOverCode: "O",
            serviceClassCode: "G",
            flightNumber: "749",
            arrivalTime: "1200", // intentionally bad time
            departureTime: "2300", // intentionally bad time
          },
        ],
      },
    ],
  },
};

export const sampleTripDetailsSyncSQSMsg = (
  orgID: string,
  externalOrgID: string,
  bookingType: BookingType,
  { originatingAirline }: any,
): TMCSpotnanaTripDetailsSyncSQSMsg => {
  const tripDetails = sampleTripDetails(bookingType, { originatingAirline });
  const syncMessage: TMCSpotnanaTripDetailsSyncSQSMsg = {
    actualTotalAmount: 109.99 + 1,
    pnrInfo: tripDetails.pnrs[0],
    entityType: EntityType.trips,
    externalOrgID,
    // @ts-expect-error TS2322
    lastSyncDateTime: null,
    orgID,
    tmcName: TMCName.spotnana,
    tripID: tripDetails.basicTripInfo.tripId,
  };

  return syncMessage;
};

export const sampleTMCReceiptSyncSQSMsg = (orgID: string, booking: IBooking): TMCReceiptMessage => {
  return { orgID, data: booking };
};

export const simpleBooking = {
  ID: "43d66e8f-f5aa-482f-bdc7-624d22e6d59d",
  sourceIDs: [
    {
      sourceName: "level2",
      sourceID: {
        ID: {
          $binary: {
            base64: "1zp0knpUR4qTC18ZzFaSnw==",
            subType: "04",
          },
        },
        orgID: {
          $binary: {
            base64: "kTbH8BgPRuqQR9I5rpU95g==",
            subType: "04",
          },
        },
      },
      locked: true,
    },
  ],
  type: "airfare",
  createdDateTime: "2023-06-13T04:03:52.708Z",
  updatedDateTime: "2023-06-13T04:04:03.697Z",
  expenseID: "29753132-e3dc-4461-8218-44920fc5be1c",
  spenderUserID: "123d5821f2c01d64d7b47987",
  userID: null,
  airfare: [],
  transaction: {
    cardID: null,
    cardLast4: "8467",
    amount: 7055626,
    expenseStatus: "unsubmitted",
    hasLevel2: true,
    createdDateTime: "2023-06-12T05:00:00.000Z",
    mcc: "3038",
    isSettled: true,
  },
  tmc: {
    tripID: null,
    bookingID: null,
    tmcName: null,
    hasTMC: false,
  },
  isUnmanaged: false,
  isCredit: false,
  isOOP: false,
  allowedTypes: ["airfare", "none"],
  startDate: "2023-06-13T06:06:00.000Z",
  endDate: "2023-06-13T14:43:00.000Z",
};

export const basicAmadeus: Record<string, IFlightInfo[]> = {
  "AA-748-2021-04-27": [
    {
      type: "DatedFlight",
      scheduledDepartureDate: "2021-04-27",
      flightDesignator: { carrierCode: "AA", flightNumber: 748 },
      flightPoints: [
        {
          iataCode: "AUS",
          departure: {
            timings: [
              {
                qualifier: "STD",
                value: "2021-08-27T18:20-04:00",
              },
            ],
          },
        },
        {
          iataCode: "BUF",
          arrival: {
            timings: [
              {
                qualifier: "STA",
                value: "2021-08-27T20:25-02:00",
              },
            ],
          },
        },
      ],
      segments: [
        {
          boardPointIataCode: "AUS",
          offPointIataCode: "BUF",
          scheduledSegmentDuration: "PT2H5M",
        },
      ],
      legs: [
        {
          boardPointIataCode: "AUS",
          offPointIataCode: "BUF",
          aircraftEquipment: { aircraftType: "772" },
          scheduledLegDuration: "PT2H5M",
        },
      ],
    },
  ],
  // Mimic the intentonnal bad date in basicAirfareLevel2Data
  "AA-749-0000-00-00": [
    {
      type: "DatedFlight",
      scheduledDepartureDate: "0000-00-00",
      flightDesignator: { carrierCode: "AA", flightNumber: 749 },
      flightPoints: [
        {
          iataCode: "BUF",
          departure: {
            timings: [
              {
                qualifier: "STD",
                value: "2021-08-27T18:20-04:00",
              },
            ],
          },
        },
        {
          iataCode: "SEA",
          arrival: {
            timings: [
              {
                qualifier: "STA",
                value: "2021-08-27T20:25-02:00",
              },
            ],
          },
        },
      ],
      segments: [
        {
          boardPointIataCode: "BUF",
          offPointIataCode: "SEA",
          scheduledSegmentDuration: "PT2H5M",
        },
      ],
      legs: [
        {
          boardPointIataCode: "BUF",
          offPointIataCode: "SEA",
          aircraftEquipment: { aircraftType: "772" },
          scheduledLegDuration: "PT2H5M",
        },
      ],
    },
  ],
};
