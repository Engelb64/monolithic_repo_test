import { MockedProvider } from "@apollo/react-testing";
import { render } from "@testing-library/react";
import _ from "lodash";

import { RoleCode } from "@core/access-checker";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import featureFlags from "../../../utils/featureFlags";
import VehicleRentalBooking from "../VehicleRentalBooking/index";
import MockComponent from "./MockComponent";

const fields = [
  {
    _name: "Car rental",
    isVisible: true,
    isEnabled: true,
    fields: [
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.vehicleRental[0].renterName",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.vehicleRental[0].rentalAgreementNumber",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.vehicleRental[0].rentalClassName",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.vehicleRental[0].checkoutDate",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.vehicleRental[0].rentalLocationCity",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.vehicleRental[0].returnDate",
      },
      {
        isVisible: true,
        isEnabled: true,
        property: "fields.travel.booking.vehicleRental[0].returnCity",
      },
    ],
  },
];

const nonEditableFields = [
  {
    _name: "Car rental",
    isVisible: true,
    isEnabled: false,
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
  },
];

const vehicleRentalBooking = {
  ID: "vehicle-rental-booking",
  type: "vehicleRental",
  tmc: { hasTMC: true },
  transaction: { hasLevel2: true },
  sourceIDs: [],
  vehicleRental: [
    {
      checkoutDate: "2021-01-01",
      customerServiceNumber: "1111111",
      programCode: "123456",
      rentalAgreementNumber: "QQWER-4567",
      rentalClassID: "0001",
      rentalClassName: "moped",
      rentalLocationCity: "rentalLocationCity",
      rentalLocationCountry: "rentalLocationCountry",
      rentalLocationID: "rentalLocationID",
      rentalLocationState: "rentalLocationState",
      rentalRate: 12,
      rentalRateIndicator: "U",
      renterName: "Alex Peterson",
      returnCity: "returnCity",
      returnCountry: "returnCountry",
      returnDate: "2022-02-01",
      returnLocationID: "returnLocationID",
      returnState: "returnState",
      totalMiles: "1000",
    },
  ],
};

describe("VehicleRentalBookingDetails", () => {
  const TestComponent = ({
    fields: bookingFields,
    booking,
    userRole = RoleCode.FM,
    mocks = [],
    readOnlyView,
  }) => (
    <AuthUserContext.Provider value={{ toggles: [featureFlags.BOOKING_MATCHING] }}>
      <MockedProvider mocks={mocks}>
        <MockComponent>
          <VehicleRentalBooking
            booking={booking}
            fields={bookingFields}
            userRole={userRole}
            shouldShowReadOnly={readOnlyView}
          />
        </MockComponent>
      </MockedProvider>
    </AuthUserContext.Provider>
  );

  it("should just display booking vehicleRental information", async () => {
    const booking = _.cloneDeep(vehicleRentalBooking);
    const { getByText } = render(
      <TestComponent booking={booking} fields={nonEditableFields} readOnlyView />,
    );

    expect(getByText("Renter name")).toBeInTheDocument();
    expect(getByText(vehicleRentalBooking.vehicleRental[0].renterName)).toBeInTheDocument();
    expect(getByText("Rental agreement number")).toBeInTheDocument();
    expect(
      getByText(vehicleRentalBooking.vehicleRental[0].rentalAgreementNumber),
    ).toBeInTheDocument();
    expect(getByText("Car class")).toBeInTheDocument();
    expect(getByText(vehicleRentalBooking.vehicleRental[0].rentalClassName)).toBeInTheDocument();
    expect(getByText(/Feb 01, 2022/)).toBeInTheDocument();
    expect(getByText(/Jan 01, 2021/)).toBeInTheDocument();
  });

  it("should display forms", async () => {
    const booking = _.cloneDeep(vehicleRentalBooking);
    booking.vehicleRental[0].renterName = null;
    booking.vehicleRental[0].rentalAgreementNumber = null;
    booking.vehicleRental[0].rentalClassID = null;
    booking.vehicleRental[0].rentalClassName = null;
    booking.vehicleRental[0].returnLocationID = null;
    booking.vehicleRental[0].rentalLocationID = null;
    booking.vehicleRental[0].checkoutDate = null;
    booking.vehicleRental[0].returnDate = null;
    booking.vehicleRental[0].rentalLocationCity = null;
    booking.vehicleRental[0].rentalLocationCountry = null;
    booking.vehicleRental[0].rentalLocationState = null;

    const { queryByTestId, getByText } = render(
      <TestComponent booking={booking} fields={fields} readOnlyView />,
    );

    expect(queryByTestId("rental-booking-details")).toBeInTheDocument();

    expect(getByText("Renter name")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[0].property)).toBeInTheDocument();
    expect(getByText("Rental agreement number")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[1].property)).toBeInTheDocument();
    expect(getByText("Car class")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[2].property)).toBeInTheDocument();
    expect(getByText("Pickup date")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[3].property)).toBeInTheDocument();
    expect(getByText("Return date")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[5].property)).toBeInTheDocument();
    expect(getByText("Return location")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[4].property)).toBeInTheDocument();
  });

  it("should hide if vehicleRental fields isVisible=false", async () => {
    const adjustedFields = _.cloneDeep(fields);
    adjustedFields[0].isVisible = false;
    const { queryByTestId } = render(
      <TestComponent booking={vehicleRentalBooking} fields={adjustedFields} />,
    );
    expect(queryByTestId("rental-booking-details")).not.toBeInTheDocument();
  });

  it("should respect isEnabled flag on fields", async () => {
    const adjustedFields = _.cloneDeep(fields);
    const [renterNameField, __, carClassField] = adjustedFields[0].fields;
    renterNameField.isEnabled = false;
    carClassField.isEnabled = false;
    const booking = _.cloneDeep(vehicleRentalBooking);
    // booking.vehicleRental[0].renterName = null;
    booking.vehicleRental[0].rentalAgreementNumber = null;
    booking.vehicleRental[0].returnLocationID = null;
    booking.vehicleRental[0].rentalLocationID = null;
    booking.vehicleRental[0].checkoutDate = null;
    booking.vehicleRental[0].returnDate = null;
    booking.vehicleRental[0].rentalLocationCity = null;
    booking.vehicleRental[0].rentalLocationCountry = null;
    booking.vehicleRental[0].rentalLocationState = null;

    const { queryByTestId, getByText } = render(
      <TestComponent booking={booking} fields={adjustedFields} readOnlyView />,
    );

    expect(queryByTestId("rental-booking-details")).toBeInTheDocument();

    expect(getByText("Renter name")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[0].property)).not.toBeInTheDocument();
    expect(getByText("Rental agreement number")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[1].property)).toBeInTheDocument();
    expect(getByText("Car class")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[2].property)).not.toBeInTheDocument();
    expect(getByText("Pickup date")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[3].property)).toBeInTheDocument();
    expect(getByText("Return date")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[5].property)).toBeInTheDocument();
    expect(getByText("Return location")).toBeInTheDocument();
    expect(queryByTestId(fields[0].fields[4].property)).toBeInTheDocument();
  });
});
