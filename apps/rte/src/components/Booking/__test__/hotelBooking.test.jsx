import { MockedProvider } from "@apollo/react-testing";
import { fireEvent, render } from "@testing-library/react";
import _ from "lodash";

import { RoleCode } from "@core/access-checker";

import HotelBooking from "../HotelBooking/index";
import MockComponent from "./MockComponent";

const fields = [
  {
    _name: "Lodging",
    isVisible: true,
    isEnabled: true,
    fields: [
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.hotel[0].renterName",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.hotel[0].folioName",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.hotel[0].checkInDate",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.hotel[0].checkOutDate",
      },
    ],
  },
];

const notEditableFields = [
  {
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
  },
];

const hotelBooking = {
  ID: "hotel-booking",
  type: "hotel",
  sourceIDs: [],
  hotel: [
    {
      folioName: "123456",
      arrivalDate: "2022-11-08",
      departureDate: "2022-11-13",
      roomRate: null,
      roomTax: null,
      propertyPhoneNumber: "4073134300",
      customerServiceNumber: "4073134300",
      renterName: "Tom Cat",
      merchantName: "Hyatt Regency Calgary",
      checkInDate: "2022-01-01",
      checkOutDate: "2022-01-20",
      checkInTime: null,
      checkOutTime: null,
      address: {
        address: "700 Centre Street SE",
        city: "Calgary",
        state: "AB",
      },
    },
  ],
  __typename: "BookingField",
};

describe("HotelBookingDetails", () => {
  const TestComponent = ({
    fields: bookingFields,
    booking,
    userRole = RoleCode.FM,
    mocks = [],
  }) => (
    <MockedProvider mocks={mocks}>
      <MockComponent>
        <HotelBooking booking={booking} fields={bookingFields} userRole={userRole} />
      </MockComponent>
    </MockedProvider>
  );

  it("should just display booking hotel information", async () => {
    const booking = _.cloneDeep(hotelBooking);
    const { findByText } = render(<TestComponent booking={booking} fields={notEditableFields} />);

    expect(await findByText("Guest name")).toBeInTheDocument();
    expect(await findByText("Folio number")).toBeInTheDocument();
    expect(await findByText("Check-in")).toBeInTheDocument();
    expect(await findByText("Check-out")).toBeInTheDocument();
    expect(await findByText("Jan 01, 2022")).toBeInTheDocument();
    expect(await findByText("Jan 20, 2022")).toBeInTheDocument();
    expect(await findByText("19 nights")).toBeInTheDocument();
    expect(await findByText(hotelBooking.hotel[0].renterName)).toBeInTheDocument();
    expect(await findByText(hotelBooking.hotel[0].folioName)).toBeInTheDocument();
  });

  it("should display forms", async () => {
    const booking = _.cloneDeep(hotelBooking);
    booking.hotel[0].renterName = null;
    booking.hotel[0].folioName = null;
    booking.hotel[0].checkInDate = null;
    booking.hotel[0].checkOutDate = null;

    const { findByText, findByTestId } = render(
      <TestComponent booking={booking} fields={fields} />,
    );

    expect(await findByText("Guest name")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[0].property)).toBeInTheDocument();
    expect(await findByText("Folio name")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[1].property)).toBeInTheDocument();
    expect(await findByText("Check-in")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[2].property)).toBeInTheDocument();
    expect(await findByText("Check-out")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[3].property)).toBeInTheDocument();
  });

  it("should show labels", async () => {
    const booking = _.cloneDeep(hotelBooking);
    booking.hotel[0].renterName = null;
    booking.hotel[0].folioName = null;
    booking.hotel[0].checkInDate = null;
    booking.hotel[0].checkOutDate = null;

    const { findByText, findByTestId, getByText } = render(
      <TestComponent booking={booking} fields={fields} />,
    );

    expect(await findByText("Guest name")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[0].property)).toBeInTheDocument();
    expect(await findByText("Folio name")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[1].property)).toBeInTheDocument();
    expect(await findByText("Check-in")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[2].property)).toBeInTheDocument();
    expect(await findByText("Check-out")).toBeInTheDocument();
    expect(await findByTestId(fields[0].fields[3].property)).toBeInTheDocument();

    const checkInInput = await findByTestId("fields.travel.booking.hotel[0].checkInDate");
    const checkOutInput = await findByTestId("fields.travel.booking.hotel[0].checkOutDate");

    fireEvent.click(checkInInput);
    let today = await findByText("Today");
    fireEvent.click(today);
    fireEvent.click(checkOutInput);
    today = await findByText("Today");
    fireEvent.click(today);
    fireEvent.click(checkInInput);
    today = await findByText("Today");
    fireEvent.click(today);

    const labelCheckOut = getByText("Check out date should not be before Check in date");
    const labelCheckIn = getByText("Check in date should not be after Check out date");

    expect(labelCheckIn).toBeInTheDocument();
    expect(labelCheckOut).toBeInTheDocument();
  });
});
