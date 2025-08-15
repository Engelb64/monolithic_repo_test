import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render, within } from "@testing-library/react";
import { GraphQLError } from "graphql";
import _ from "lodash";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { GET_BOOKING, GET_BOOKING_MATCHES } from "../../../services/graphql/queries";
import { BookingPlatform } from "../../../utils/constants";
import featureFlags from "../../../utils/featureFlags";
import Booking from "../index";
import MockComponent from "./MockComponent";

const vehicleRentalBooking = {
  ID: "vehicle-rental-booking",
  type: "vehicleRental",
  sourceIDs: [],
  transaction: {
    hasLevel2: true,
    isSettled: true,
  },
  tmc: {
    hasTMC: false,
    tmcName: "spotnana",
  },
  vehicleRental: [
    {
      rentalLocationID: "BNAT02",
      returnState: "TN",
      rentalRate: 0,
      rentalLocationCountry: "USA",
      rentalLocationCity: "NASHVILLE",
      returnCountry: "USA",
      rentalClassID: "IC",
      rentalAgreementNumber: "848538321",
      rentalLocationState: "TN",
      returnDate: "2021-02-26",
      checkoutDate: "2021-02-24",
      customerServiceNumber: "8443702403",
      returnCity: "NASHVILLE",
      rentalRateIndicator: "D",
      renterName: "FUZZY DUNLAP",
      returnLocationID: "BNAT02",
    },
  ],
};

const airfareBooking = {
  ID: "airfare-booking",
  type: "airfare",
  sourceIDs: [],
  platform: null,
  transaction: {
    hasLevel2: true,
    isSettled: true,
  },
  tmc: {
    hasTMC: false,
    tmcName: "spotnana",
  },
  airfare: [
    {
      passengerName: "MCCOY/REAL JOHNS",
      ticketNumber: "01200000000311",
      totalFees: 0,
      totalFare: 6640,
      travelAgencyName: "SPOTNANA TECHNO",
      totalTaxes: 0,
      travelAgencyCode: "45699150",
      flightLegs: [
        {
          departureTime: "08:55:00",
          arrivalTime: "16:57:00",
          destinationAirportCode: "MSP",
          fare: 0,
          originAirportCode: "ORD",
          departureDate: "2021-03-30",
          carrierCode: "UA",
          fee: 0,
          fareBasisCode: "KAG2AK",
          StopOverCode: "O",
          serviceClassCode: "K",
          flightNumber: "3624",
        },
      ],
      issuingCarrier: "016",
      issueDate: "2021-02-18",
    },
  ],
};

const hotelBooking = {
  ID: "hotel-booking",
  type: "hotel",
  sourceIDs: [],
  hotel: [],
  __typename: "BookingField",
};

const mockFields = [
  {
    ID: "0e578d2d-6dd5-4863-8534-73fec7a7571d",
    referenceID: "159b2a9a-1ecd-4e78-9296-8ee0790ac470",
    isEnabled: true,
    isRequired: true,
    isVisible: true,
    isUserDefined: false,
    _name: "Booking type",
    name: "Booking type",
    optionKey: "name",
    property: "fields.travel.booking.type",
    readProperty: "fields.travel.booking.type",
    style: "",
    valueType: "string",
    _uiType: "input-dropdown-list",
    uiType: "input-dropdown-list",
    visibilityRuleIDs: [],
    values: [
      {
        ID: "airfare",
        id: "0000|airfare",
        name: "Airfare",
        ruleIDs: ["7d9844055-605e-491a-a577-aeea13a90df5"],
        isDeleted: false,
      },
      {
        ID: "vehicleRental",
        id: "0000|vehicleRental",
        name: "Car Rental",
        ruleIDs: ["b8966dc0-ae0a-4124-b42f-5dbfdc339289"],
        isDeleted: false,
      },
      {
        ID: "hotel",
        id: "0000|hotel",
        name: "Lodging",
        ruleIDs: ["77c815cd-c751-496e-8b1d-f2b9b9c15063"],
        isDeleted: false,
      },
      {
        ID: "none",
        id: "0000|none",
        name: "This is not a booking expense",
        ruleIDs: ["25b9d019-3b23-499e-ba1a-11b517f7a342"],
        isDeleted: false,
      },
      {
        ID: "unknown",
        id: "0000|unknown",
        name: "Unknown",
        ruleIDs: ["221ac056-c724-458f-a256-4f890b95bb7e"],
        isDeleted: false,
      },
    ],
    offset: "Unknown|unknown",
    type: "Field",
    totalValuesSize: 5,
    expenseID: "9e6441a9-b8d6-4b5c-92a0-b81f4a1fa8ce",
    calculatedProperties: null,
    _defaultValue: null,
    defaultValue: null,
    __typename: "EvaluatedExpenseFormField",
    fields: null,
  },
];

const mockAirfareField = {
  _name: "Airfare",
  isVisible: true,
  isEnabled: true,
  fields: [
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].ticketNumber",
    },
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].issuingCarrier",
    },
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].issueDate",
    },
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].passengerName",
    },
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].flightLegs[0].departureDate",
    },
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].flightLegs[0].flightNumber",
    },
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].flightLegs[0].serviceClassCode",
    },
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].flightLegs[0].originAirportCode",
    },
    {
      isVisible: true,
      isEnabled: true,
      property: "fields.travel.booking.airfare[0].flightLegs[0].destinationAirportCode",
    },
  ],
};

const mockVehicelRentalField = {
  _name: "Car rental",
  isVisible: true,
  isEnabled: true,
  fields: [
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.vehicleRental[0].renterName",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.vehicleRental[0].rentalAgreementNumber",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.vehicleRental[0].rentalClassName",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.vehicleRental[0].checkoutDate",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.vehicleRental[0].rentalLocationCity",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.vehicleRental[0].returnDate",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.vehicleRental[0].returnLocationID",
    },
  ],
};

const mockHotelField = {
  _name: "Lodging",
  isVisible: true,
  isEnabled: false,
  fields: [
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.hotel[0].renterName",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.hotel[0].folioName",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.hotel[0].checkInDate",
    },
    {
      isVisible: true,
      isEnabled: false,
      property: "fields.travel.booking.hotel[0].checkOutDate",
    },
  ],
};

const fieldsWithTMCMatcher = [
  {
    ID: "eb17ee64-9c20-4387-bc17-150a8bc543c8",
    isEnabled: false,
    isRequired: false,
    isVisible: true,
    isUserDefined: false,
    _name: "Booking data incomplete",
    property: "message.travel.bookingDataIncomplete",
    valueType: "string",
    type: "Message",
    data: {
      title: "Booking data incomplete",
      subtitle: "Select a Spotnana booking to match to this expense",
    },
    isInteractive: true,
    fields: null,
  },
];

const waitingMessageField = {
  ID: "waitingForData",
  isEnabled: false,
  isRequired: false,
  isVisible: true,
  _name: "Processing booking data",
  property: "message.travel.waitForL2Airfare",
  valueType: "string",
  type: "Message",
  data: {
    title: "Processing booking data",
    subtitle: "We are retrieving more data about this booking",
  },
  isInteractive: false,
};

const bookingsMocks = (bookingID) => [
  {
    request: {
      query: GET_BOOKING_MATCHES,
      // TODO: this will expand as we turn on additional filter fields
      variables: {
        bookingID,
        tmc: "spotnana",
      },
    },
    result: {
      data: {
        bookingMatches: {
          matches: [
            {
              ID: "d65df852-8080-4765-8665-f58433fca872",
              isUnmanaged: false,
              platform: BookingPlatform.spotnana,
              type: "airfare",
              sourceIDs: [
                {
                  sourceName: "spotnana",
                  locked: false,
                  sourceID: {
                    ID: "5adfbbbb-c0e4-4d58-b18b-ccdd29fb0e1e",
                    orgID: "b6135ae6-216e-43e8-85ee-75978f765f0e",
                    __typename: "SourceID",
                  },
                  __typename: "BookingSourceID",
                },
              ],
              transaction: {
                hasLevel2: false,
                isSettled: false,
                __typename: "BookingFieldTransaction",
              },
              tmc: {
                hasTMC: true,
                tmcName: "Spotnana",
                __typename: "BookingFieldTMC",
              },
              airfare: [
                {
                  flightLegs: [
                    {
                      airlineName: null,
                      arrivalTime: "23:41",
                      carrierCode: "DL",
                      destinationAirportCode: "MSP",
                      destinationAirportName: null,
                      departureTime: "21:19",
                      travelDate: null,
                      flightDuration: null,
                      flightNumber: "1465",
                      originAirportCode: "SAN",
                      originAirportName: null,
                      serviceClassCode: "U",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      __typename: "FlightLegField",
                    },
                    {
                      airlineName: null,
                      arrivalTime: "13:02",
                      carrierCode: "DL",
                      destinationAirportCode: "SAN",
                      destinationAirportName: null,
                      departureTime: "23:59",
                      flightDuration: null,
                      flightNumber: "1115",
                      originAirportCode: "MSP",
                      originAirportName: null,
                      serviceClassCode: "X",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                  ],
                  issueDate: "2022-08-16",
                  issuingCarrierName: "Delta Air Lines, Inc.",
                  passengerName: "Cartwright, Antonette",
                  ticketNumber: "94924376689860",
                  travelAgencyName: "SPOTNANA TECHNO",
                  __typename: "AirfareField",
                },
              ],
              vehicleRental: null,
              hotel: null,
              __typename: "BookingField",
            },
            {
              ID: "aca9dc7b-041c-4f2c-972c-3a5c35ea838f",
              type: "airfare",
              isUnmanaged: false,
              platform: BookingPlatform.spotnana,
              sourceIDs: [
                {
                  sourceName: "spotnana",
                  locked: false,
                  sourceID: {
                    ID: "1ad6e207-686b-4399-bd22-b5a9e68c0448",
                    orgID: "b6135ae6-216e-43e8-85ee-75978f765f0e",
                    __typename: "SourceID",
                  },
                  __typename: "BookingSourceID",
                },
              ],
              transaction: {
                hasLevel2: false,
                isSettled: false,
                __typename: "BookingFieldTransaction",
              },
              tmc: {
                hasTMC: true,
                tmcName: "Spotnana",
                __typename: "BookingFieldTMC",
              },
              airfare: [
                {
                  flightLegs: [
                    {
                      airlineName: null,
                      arrivalTime: "09:49",
                      carrierCode: "DL",
                      destinationAirportCode: "MSP",
                      destinationAirportName: null,
                      departureTime: "00:00",
                      flightDuration: null,
                      flightNumber: "1465",
                      originAirportCode: "SAN",
                      originAirportName: null,
                      serviceClassCode: "U",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                    {
                      airlineName: null,
                      arrivalTime: "14:22",
                      carrierCode: "DL",
                      destinationAirportCode: "SAN",
                      destinationAirportName: null,
                      departureTime: "13:06",
                      flightDuration: null,
                      flightNumber: "1115",
                      originAirportCode: "MSP",
                      originAirportName: null,
                      serviceClassCode: "X",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                  ],
                  issueDate: "2022-08-15",
                  issuingCarrierName: "Delta Air Lines, Inc.",
                  passengerName: "Yundt, Cullen",
                  ticketNumber: "79313746895370",
                  travelAgencyName: "SPOTNANA TECHNO",
                  __typename: "AirfareField",
                },
              ],
              vehicleRental: null,
              hotel: null,
              __typename: "BookingField",
            },
            {
              ID: "fd987409-8753-4d2f-ad2f-311428d5853d",
              type: "airfare",
              isUnmanaged: false,
              platform: BookingPlatform.spotnana,
              sourceIDs: [
                {
                  sourceName: "spotnana",
                  locked: false,
                  sourceID: {
                    ID: "370da4d2-651b-456c-817a-94271b135326",
                    orgID: "b6135ae6-216e-43e8-85ee-75978f765f0e",
                    __typename: "SourceID",
                  },
                  __typename: "BookingSourceID",
                },
              ],
              transaction: {
                hasLevel2: false,
                isSettled: false,
                __typename: "BookingFieldTransaction",
              },
              tmc: {
                hasTMC: true,
                tmcName: "Spotnana",
                __typename: "BookingFieldTMC",
              },
              airfare: [
                {
                  flightLegs: [
                    {
                      airlineName: null,
                      arrivalTime: "11:53",
                      carrierCode: "DL",
                      destinationAirportCode: "MSP",
                      destinationAirportName: null,
                      departureTime: "07:48",
                      flightDuration: null,
                      flightNumber: "1465",
                      originAirportCode: "SAN",
                      originAirportName: null,
                      serviceClassCode: "U",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                    {
                      airlineName: null,
                      arrivalTime: "15:34",
                      carrierCode: "DL",
                      destinationAirportCode: "SAN",
                      destinationAirportName: null,
                      departureTime: "15:20",
                      flightDuration: null,
                      flightNumber: "1115",
                      originAirportCode: "MSP",
                      originAirportName: null,
                      serviceClassCode: "X",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                  ],
                  issueDate: "2022-08-15",
                  issuingCarrierName: "Delta Air Lines, Inc.",
                  passengerName: "Carter, Cletus",
                  ticketNumber: "89212462070270",
                  travelAgencyName: "SPOTNANA TECHNO",
                  __typename: "AirfareField",
                },
              ],
              vehicleRental: null,
              hotel: null,
              __typename: "BookingField",
            },
            {
              ID: "a1a83a5a-867f-4fa3-a687-56b9671a82b3",
              type: "airfare",
              isUnmanaged: false,
              platform: BookingPlatform.spotnana,
              sourceIDs: [
                {
                  sourceName: "spotnana",
                  locked: false,
                  sourceID: {
                    ID: "265483d7-a47a-4914-8fe6-56cda03a79a0",
                    orgID: "b6135ae6-216e-43e8-85ee-75978f765f0e",
                    __typename: "SourceID",
                  },
                  __typename: "BookingSourceID",
                },
              ],
              transaction: {
                hasLevel2: false,
                isSettled: false,
                __typename: "BookingFieldTransaction",
              },
              tmc: {
                hasTMC: true,
                tmcName: "Spotnana",
                __typename: "BookingFieldTMC",
              },
              airfare: [
                {
                  flightLegs: [
                    {
                      airlineName: null,
                      arrivalTime: "23:33",
                      carrierCode: "DL",
                      destinationAirportCode: "MSP",
                      destinationAirportName: null,
                      departureTime: "19:51",
                      flightDuration: null,
                      flightNumber: "1465",
                      originAirportCode: "SAN",
                      originAirportName: null,
                      serviceClassCode: "U",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                    {
                      airlineName: null,
                      arrivalTime: "14:36",
                      carrierCode: "DL",
                      destinationAirportCode: "SAN",
                      destinationAirportName: null,
                      departureTime: "12:27",
                      flightDuration: null,
                      flightNumber: "1115",
                      originAirportCode: "MSP",
                      originAirportName: null,
                      serviceClassCode: "X",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                  ],
                  issueDate: "2022-08-15",
                  issuingCarrierName: "Delta Air Lines, Inc.",
                  passengerName: "Bayer, Reese",
                  ticketNumber: "98907009519770",
                  travelAgencyName: "SPOTNANA TECHNO",
                  __typename: "AirfareField",
                },
              ],
              vehicleRental: null,
              hotel: null,
              __typename: "BookingField",
            },
            {
              ID: "3d21e41c-62b6-4dd9-ba87-ba22a3fa29ce",
              type: "airfare",
              isUnmanaged: false,
              platform: BookingPlatform.spotnana,
              sourceIDs: [
                {
                  sourceName: "spotnana",
                  locked: false,
                  sourceID: {
                    ID: "3970e776-9d63-4336-b0d8-53db4038f214",
                    orgID: "b6135ae6-216e-43e8-85ee-75978f765f0e",
                    __typename: "SourceID",
                  },
                  __typename: "BookingSourceID",
                },
              ],
              transaction: {
                hasLevel2: false,
                isSettled: false,
                __typename: "BookingFieldTransaction",
              },
              tmc: {
                hasTMC: true,
                tmcName: "Spotnana",
                __typename: "BookingFieldTMC",
              },
              airfare: [
                {
                  flightLegs: [
                    {
                      airlineName: null,
                      arrivalTime: "23:17",
                      carrierCode: "DL",
                      destinationAirportCode: "MSP",
                      destinationAirportName: null,
                      departureTime: "18:17",
                      flightDuration: null,
                      flightNumber: "1465",
                      originAirportCode: "SAN",
                      originAirportName: null,
                      serviceClassCode: "U",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                    {
                      airlineName: null,
                      arrivalTime: "10:49",
                      carrierCode: "DL",
                      destinationAirportCode: "SAN",
                      destinationAirportName: null,
                      departureTime: "08:00",
                      flightDuration: null,
                      flightNumber: "1115",
                      originAirportCode: "MSP",
                      originAirportName: null,
                      serviceClassCode: "X",
                      serviceClassName: null,
                      departureDate: null,
                      arrivalDate: null,
                      travelDate: null,
                      __typename: "FlightLegField",
                    },
                  ],
                  issueDate: "2022-08-16",
                  issuingCarrierName: "Delta Air Lines, Inc.",
                  passengerName: "Dach, Leta",
                  ticketNumber: "05274480614440",
                  travelAgencyName: "SPOTNANA TECHNO",
                  __typename: "AirfareField",
                },
              ],
              vehicleRental: null,
              hotel: null,
              __typename: "BookingField",
            },
          ],
          matchType: "good",
          __typename: "BookingMatches",
        },
      },
    },
  },
];

describe("Booking Component", () => {
  const TestComponent = ({
    booking,
    loadBooking = false,
    mocks = [],
    fields = mockFields,
    isBookingMatchingEnabled = true,
    tmcEnabled = false,
    isBookingFormVisible = true,
  }) => (
    <AuthUserContext.Provider value={{ toggles: [featureFlags.BOOKING_MATCHING] }}>
      <MockedProvider mocks={mocks}>
        <MockComponent>
          <Booking
            booking={booking}
            loadBooking={loadBooking}
            isBookingToggleEnabled
            fields={fields}
            isBookingMatchingEnabled={isBookingMatchingEnabled}
            tmcEnabled={tmcEnabled}
            transactionDetails={{}}
            isBookingFormVisible={isBookingFormVisible}
          />
        </MockComponent>
      </MockedProvider>
    </AuthUserContext.Provider>
  );

  it("should render a VehicleRental Component if passed a VehicleRental Booking", async () => {
    const testID = "rental-booking-details";
    const { getByTestId } = render(
      <TestComponent booking={vehicleRentalBooking} fields={[mockVehicelRentalField]} />,
    );
    expect(getByTestId(testID)).toBeInTheDocument();
  });

  it("should display details if no field definition for VehicleRentalBooking type but data present (legacy view)", async () => {
    const testID = "rental-booking-details";
    const { queryByTestId } = render(<TestComponent booking={vehicleRentalBooking} />);
    const node = queryByTestId(testID);
    expect(node).toBeInTheDocument();
  });

  it("should show no booking details if field definition says isVisible=false for vehicleRentalBooking type", async () => {
    const booking = vehicleRentalBooking;
    const testID = "rental-booking-details";
    const field = _.cloneDeep(mockVehicelRentalField);
    field.isVisible = false;
    const { queryByTestId } = render(<TestComponent booking={booking} fields={[field]} />);

    const node = queryByTestId(testID);
    expect(node).not.toBeInTheDocument();
  });

  it("should render an Airfare Component if passed an airfare booking and form supports", async () => {
    const booking = airfareBooking;
    const testID = "airfare-booking-details";
    const { queryByTestId } = render(
      <TestComponent booking={booking} fields={[mockAirfareField]} />,
    );

    const node = queryByTestId(testID);
    expect(node).toBeInTheDocument();
  });

  it("should display airfare if no field defintion for airfareBooking type but data present (legacy view)", async () => {
    const booking = airfareBooking;
    const testID = "airfare-booking-details";
    const { queryByTestId } = render(<TestComponent booking={booking} />);

    const node = queryByTestId(testID);
    expect(node).toBeInTheDocument();
  });

  it("should show no booking details if field definition says isVisible=false for airfareBooking type", async () => {
    const booking = hotelBooking;
    const testID = "airfare-booking-details";
    const field = _.cloneDeep(mockAirfareField);
    field.isVisible = false;
    const { queryByTestId } = render(<TestComponent booking={booking} fields={[field]} />);

    const node = queryByTestId(testID);
    expect(node).not.toBeInTheDocument();
  });

  it("should render a Hotel Component if passed a Hotel booking and form supports", async () => {
    const booking = hotelBooking;
    const testID = "hotel-booking-details";
    const { getByText, queryByTestId } = render(
      <TestComponent booking={booking} fields={[mockHotelField]} />,
    );
    // Test will change as swap in component
    expect(getByText("Lodging")).toBeInTheDocument();
    const node = queryByTestId(testID);
    expect(node).toBeInTheDocument();
  });

  it("should no booking details if field definition says isVisible=false for hotelBooking type", async () => {
    const booking = hotelBooking;
    const testID = "hotel-booking-details";
    const field = _.cloneDeep(mockHotelField);
    field.isVisible = false;
    const { queryByTestId } = render(<TestComponent booking={booking} fields={[field]} />);

    const node = queryByTestId(testID);
    expect(node).not.toBeInTheDocument();
  });

  it("should show an error if unable to load booking", async () => {
    const text = new RegExp("There was an error loading this component.");
    const booking = hotelBooking;

    const mocks = [
      {
        request: {
          query: GET_BOOKING,
          variables: {
            bookingID: "hotel-booking",
          },
        },
        result: {
          errors: [new GraphQLError("Error!")],
        },
      },
    ];
    const { findByText } = render(<TestComponent booking={booking} loadBooking mocks={mocks} />);
    const errorMessage = await findByText(text);
    expect(errorMessage).toBeInTheDocument();
  });

  it("should be able to load a booking", async () => {
    const errorText = new RegExp("There was an error loading this component.");
    const booking = hotelBooking;

    const mocks = [
      {
        request: {
          query: GET_BOOKING,
          variables: {
            bookingID: "hotel-booking",
          },
        },
        result: {
          data: {
            booking: {
              ID: "hotel-booking",
              type: "hotel",
              sourceIDs: [],
              hotel: [],
              airfare: null,
              vehicleRental: null,
              __typename: "BookingField",
            },
          },
        },
      },
    ];
    const { queryByText, findByText } = render(
      <TestComponent booking={booking} loadBooking mocks={mocks} />,
    );

    expect(queryByText(errorText)).not.toBeInTheDocument();
    expect(await findByText("Lodging")).toBeInTheDocument();
  });

  it("should render a list of of booking types based on field definition", async () => {
    const booking = airfareBooking;
    const { values } = mockFields[0];
    const { getByText, findByText, findByRole } = render(<TestComponent booking={booking} />);
    expect(getByText("Airfare")).toBeInTheDocument();

    const bookingTypeDropdown = await findByText("Airfare");
    // open the dropdown
    fireEvent.click(bookingTypeDropdown);
    const typeList = await findByRole("listbox");

    for (const item of values) {
      expect(within(typeList).getByText(item.name)).toBeInTheDocument();
    }
  });

  it("should gracefully degrade booking type field if booking type field is not present", async () => {
    const booking = airfareBooking;
    const { getByText, findByText, queryByRole } = render(
      <TestComponent booking={booking} fields={[]} />,
    );
    expect(getByText("Airfare")).toBeInTheDocument();

    const bookingTypeDropdown = await findByText("Airfare");
    // open the dropdown
    fireEvent.click(bookingTypeDropdown);
    const typeList = queryByRole("listbox");

    expect(typeList).not.toBeInTheDocument();
  });

  it("should gracefully degrade if Booking Matching is not enabled", async () => {
    const booking = airfareBooking;
    const { getByText, findByText, queryByRole } = render(
      <TestComponent booking={booking} isBookingMatchingEnabled={false} />,
    );
    expect(getByText("Airfare")).toBeInTheDocument();

    const bookingTypeDropdown = await findByText("Airfare");
    // open the dropdown
    fireEvent.click(bookingTypeDropdown);
    const typeList = queryByRole("listbox");

    expect(typeList).not.toBeInTheDocument();
  });
});

describe("AirfareBooking Component", () => {
  const tmcAirfareFields = [mockAirfareField, ...fieldsWithTMCMatcher];
  const TestComponent = ({
    booking,
    loadBooking = false,
    mocks = [],
    fields = tmcAirfareFields,
    isBookingMatchingEnabled = true,
    tmcEnabled = true,
  }) => (
    <AuthUserContext.Provider value={{ toggles: [featureFlags.BOOKING_MATCHING] }}>
      <MockedProvider mocks={mocks}>
        <MockComponent>
          <Booking
            booking={booking}
            loadBooking={loadBooking}
            isBookingToggleEnabled
            fields={fields}
            isBookingMatchingEnabled={isBookingMatchingEnabled}
            tmcEnabled={tmcEnabled}
            transactionDetails={{}}
          />
        </MockComponent>
      </MockedProvider>
    </AuthUserContext.Provider>
  );

  it("should just display booking information if not attached to TMC", async () => {
    const booking = _.cloneDeep(airfareBooking);
    const { queryByText } = render(
      <TestComponent booking={booking} mocks={bookingsMocks(booking.ID)} tmcEnabled={false} />,
    );

    const tmcMatcher = queryByText("Select booking");
    expect(tmcMatcher).not.toBeInTheDocument();
  });

  it("should not display tmc Matcher if enabled, but not field in form", async () => {
    const booking = _.cloneDeep(airfareBooking);
    const { queryByText } = render(<TestComponent booking={booking} fields={[mockAirfareField]} />);

    expect(queryByText("Choose a different booking")).not.toBeInTheDocument();
  });

  // Previous condition .not.toBe(null) is not recommended as it does not guarantee that element is in the document.
  // Test needs to be reviewed and fixed
  it.skip("should allow to connect an airfare TMC booking form says so", async () => {
    const booking = _.cloneDeep(airfareBooking);
    const { findByTestId } = render(
      <TestComponent booking={booking} mocks={bookingsMocks(booking.ID)} />,
    );

    const tmcMatcher = await findByTestId("tmc-matcher");

    expect(tmcMatcher).toBeInTheDocument();
    expect(await findByTestId("button-selection")).toBeInTheDocument();
  });

  it("should show waiting for message if in form and visible", async () => {
    const booking = _.cloneDeep(airfareBooking);
    /** It is decided we trust airfare level2 will have enough info, so we want to wait and trust automatch */
    const { getByText } = render(
      <TestComponent
        booking={booking}
        mocks={bookingsMocks(booking.ID)}
        fields={[...tmcAirfareFields, waitingMessageField]}
      />,
    );

    const message = getByText(waitingMessageField.data.title);
    expect(message).toBeInTheDocument();
  });

  it("should not show waiting for message if in form but isVisible=false", async () => {
    const booking = _.cloneDeep(airfareBooking);
    const msg = _.cloneDeep(waitingMessageField);
    msg.isVisible = false;
    /** It is decided we trust airfare level2 will have enough info, so we want to wait and trust automatch */
    const { queryByText } = render(
      <TestComponent
        booking={booking}
        mocks={bookingsMocks(booking.ID)}
        fields={[...tmcAirfareFields, msg]}
      />,
    );

    const message = queryByText(waitingMessageField.data.title);
    expect(message).not.toBeInTheDocument();
  });

  it("should show at most top 3 bookings to match and 1 external option", async () => {
    // Connect this booking
    const booking = _.cloneDeep(airfareBooking);
    const { findAllByTestId, findByTestId } = render(
      <TestComponent booking={booking} mocks={bookingsMocks(booking.ID)} />,
    );

    const continueButton = await findByTestId("button-selection");
    expect(continueButton).toBeDisabled();

    const matchItems = await findAllByTestId("booking-match-item");
    // 5 viable bookings
    expect(bookingsMocks(booking.ID)[0].result.data.bookingMatches.matches.length).toBe(5);
    // only three displayed in UI and one external
    expect(matchItems.length).toBe(4);
  });

  // TMCBookingMatcher is now defined in booking
  it("should have disabled connect button until match selection is made", async () => {
    // attach/detach should be shared functionality between types, so we want it defined above
    const booking = _.cloneDeep(airfareBooking);
    const { findAllByTestId, findByTestId } = render(
      <TestComponent booking={booking} mocks={bookingsMocks(booking.ID)} />,
    );

    let continueButton = await findByTestId("button-selection");
    expect(continueButton).toBeDisabled();

    const matchItems = await findAllByTestId("booking-match-item");

    expect(continueButton).toBeDisabled();
    // 5 viable bookings
    expect(bookingsMocks(booking.ID)[0].result.data.bookingMatches.matches.length).toBe(5);
    // only three displayed in UI and 1 external
    expect(matchItems.length).toBe(4);
    // select a match
    fireEvent.click(matchItems[0]);
    continueButton = await findByTestId("button-selection");
    expect(continueButton).toBeEnabled();
  });
});
