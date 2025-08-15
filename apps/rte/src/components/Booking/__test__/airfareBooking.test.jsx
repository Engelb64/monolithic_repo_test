import { MockedProvider } from "@apollo/react-testing";
import { render } from "@testing-library/react";
import _ from "lodash";

import { RoleCode } from "@core/access-checker";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import featureFlags from "../../../utils/featureFlags";
import AirfareBooking from "../AirfareBooking/index";
import MockComponent from "./MockComponent";

const fields = [
  {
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
  },
];

const nonEditableFields = [
  {
    _name: "Airfare",
    isVisible: true,
    isEnabled: true,
    fields: [
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].ticketNumber",
      },
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].issuingCarrier",
      },
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].issueDate",
      },
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].passengerName",
      },
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].flightLegs[0].departureDate",
      },
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].flightLegs[0].flightNumber",
      },
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].flightLegs[0].serviceClassCode",
      },
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].flightLegs[0].originAirportCode",
      },
      {
        isVisible: true,
        isEnabled: false,
        property: "fields.travel.booking.airfare[0].flightLegs[0].destinationAirportCode",
      },
    ],
  },
];

const airfareBooking = {
  ID: "airfare-booking",
  type: "airfare",
  sourceIDs: [],
  tmc: { hasTMC: true },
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
          departureTime: "08:55",
          arrivalTime: "16:57",
          destinationAirportCode: "MSP",
          fare: 0,
          originAirportCode: "ORD",
          departureDate: "2022-09-13",
          arrivalDate: "2022-09-13",
          carrierCode: "UA",
          fee: 0,
          fareBasisCode: "KAG2AK",
          StopOverCode: "O",
          serviceClassCode: "K",
          serviceClassName: "Economy",
          flightNumber: "3624",
          airlineName: "AVIANCA-Ecuador dba AVIANCA",
          destinationAirportName: "Los Tuxtlas Regional Airport",
          originAirportName: "Luray Caverns Airport",
          flightDuration: "10h",
        },
      ],
      issuingCarrier: "016",
      issuingCarrierName: "TEST",
      issueDate: "2022-03-13",
    },
  ],
};

describe("AirfareBookingDetails", () => {
  const TestComponent = ({
    fields: bookingFields,
    booking,
    userRole = RoleCode.FM,
    mocks = [],
    readOnlyView,
  }) => (
    <AuthUserContext.Provider
      value={{ toggles: readOnlyView ? [] : [featureFlags.BOOKING_MATCHING] }}
    >
      <MockedProvider mocks={mocks}>
        <MockComponent>
          <AirfareBooking
            booking={booking}
            fields={bookingFields}
            userRole={userRole}
            shouldShowReadOnly={readOnlyView}
          />
        </MockComponent>
      </MockedProvider>
    </AuthUserContext.Provider>
  );

  it("should just display booking airfare information", async () => {
    const booking = _.cloneDeep(airfareBooking);
    const { findByText } = render(
      <TestComponent booking={booking} fields={nonEditableFields} readOnlyView />,
    );

    expect(await findByText("Ticket number")).toBeInTheDocument();
    expect(await findByText(airfareBooking.airfare[0].ticketNumber)).toBeInTheDocument();
    expect(await findByText("Booked on")).toBeInTheDocument();
    expect(await findByText("Mar 13, 2022")).toBeInTheDocument();
    expect(await findByText("Issuing carrier")).toBeInTheDocument();
    expect(await findByText(airfareBooking.airfare[0].issuingCarrierName)).toBeInTheDocument();
    expect(await findByText("Flight date: Sep 13, 2022")).toBeInTheDocument();
    expect(await findByText("Passenger name:")).toBeInTheDocument();
    await findByText("Flight date: Sep 13, 2022");
    await findByText("Passenger name:");
  });

  it("should just display booking flightlag information", async () => {
    const booking = _.cloneDeep(airfareBooking);
    const { findByText } = render(
      <TestComponent booking={booking} fields={nonEditableFields} readOnlyView />,
    );
    const flightleg = airfareBooking.airfare[0].flightLegs[0];
    expect(await findByText(`${flightleg.originAirportCode} · 8:55 AM`)).toBeInTheDocument();
    expect(await findByText(`${flightleg.destinationAirportCode} · 4:57 PM`)).toBeInTheDocument();
    expect(await findByText(flightleg.originAirportName)).toBeInTheDocument();
    expect(await findByText(flightleg.destinationAirportName)).toBeInTheDocument();
    expect(
      await findByText(
        `${flightleg.airlineName} ${flightleg.flightNumber} · ${flightleg.serviceClassName} · ${flightleg.flightDuration}`,
      ),
    ).toBeInTheDocument();
  });

  it("should display forms", async () => {
    const booking = _.cloneDeep(airfareBooking);
    booking.airfare[0].ticketNumber = null;
    booking.airfare[0].issueDate = null;
    booking.airfare[0].passengerName = null;
    booking.airfare[0].flightLegs[0].departureDate = null;
    booking.airfare[0].flightLegs[0].flightNumber = null;
    booking.airfare[0].flightLegs[0].serviceClassCode = null;

    const { findByText } = render(<TestComponent booking={booking} fields={fields} readOnlyView />);

    expect(await findByText("Ticket number")).toBeInTheDocument();
    expect(await findByText("Booked on")).toBeInTheDocument();
    expect(await findByText("Departure date")).toBeInTheDocument();
    expect(await findByText("Flight number")).toBeInTheDocument();
    expect(await findByText("Cabin class")).toBeInTheDocument();
  });
});

describe("AirfareBookingDetailsOOP", () => {
  const TestComponent = ({
    fields: bookingFields,
    booking,
    userRole = RoleCode.FM,
    mocks = [],
  }) => (
    <AuthUserContext.Provider value={{ toggles: [featureFlags.BOOKING_MATCHING] }}>
      <MockedProvider mocks={mocks}>
        <MockComponent>
          <AirfareBooking booking={booking} fields={bookingFields} userRole={userRole} isOOP />
        </MockComponent>
      </MockedProvider>
    </AuthUserContext.Provider>
  );

  const airfareBookingOOP = _.cloneDeep(airfareBooking);

  it("should just display booking airfare information", async () => {
    const ticketNumber = "12345";
    const departureDate = "2022-10-01";
    const flightNumber = "7777777";
    const arrivalAirport = "Arrival airport name";
    const departureAirport = "Departure airport name";

    airfareBookingOOP.airfare = [
      {
        ticketNumber,
        flightLegs: [
          {
            departureDate,
            flightNumber,
            originAirportCode: arrivalAirport,
            destinationAirportCode: departureAirport,
          },
        ],
      },
    ];

    const { findByText, findByTestId } = render(
      <TestComponent booking={airfareBookingOOP} fields={fields} />,
    );

    expect(await findByText("Ticket number")).toBeInTheDocument();
    const ticketNumberField = await findByTestId(fields[0].fields[0].property);
    expect(ticketNumberField.value).toBe(ticketNumber);
    expect(await findByText("Departure date")).toBeInTheDocument();
    expect(await findByText("Flight number")).toBeInTheDocument();
  });

  it("should display forms", async () => {
    airfareBookingOOP.airfare = [{}];

    const { findByText, findByTestId } = render(
      <TestComponent booking={airfareBookingOOP} fields={fields} />,
    );

    expect(await findByText("Ticket number")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[0].property)).toBeInTheDocument();
    expect(await findByText("Departure date")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[3].property)).toBeInTheDocument();
    expect(await findByText("Flight number")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[4].property)).toBeInTheDocument();
    expect(await findByText("Arrival airport")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[7].property)).toBeInTheDocument();
    expect(await findByText("Departure airport")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[0].property)).toBeInTheDocument();
  });
});
