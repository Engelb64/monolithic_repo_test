import { render } from "@testing-library/react";
import PropTypes from "prop-types";

import CarRentalBookingDetails from "../CarRentalBookingDetails";

const roundTripBooking = {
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
};

const testID = "rental-booking-details";

const TestComponent = ({ bookingDetails }) => (
  <CarRentalBookingDetails bookingDetails={bookingDetails} />
);

describe("CarRentalBookingDetails component", () => {
  it("should render if bookingDetails is provided", () => {
    const { getByTestId } = render(<TestComponent bookingDetails={roundTripBooking} />);
    expect(getByTestId(testID)).toBeInTheDocument();
  });

  it("should title case renter name if all capital", () => {
    const { getByLabelText } = render(<TestComponent bookingDetails={roundTripBooking} />);
    const rentersName = getByLabelText("Renter name");
    expect(rentersName).toBeInTheDocument();
    expect(rentersName).toHaveTextContent("Fuzzy Dunlap");
  });

  it("should title case renter name if all lower", () => {
    const bookingDetails = { ...roundTripBooking };
    bookingDetails.rentersName = "fuzzy dunlap";
    const { getByLabelText } = render(<TestComponent bookingDetails={bookingDetails} />);
    const rentersName = getByLabelText("Renter name");
    expect(rentersName).toBeInTheDocument();
    expect(rentersName).toHaveTextContent("Fuzzy Dunlap");
  });

  it("should format 10 digit Customer service number", () => {
    const { getByLabelText } = render(<TestComponent bookingDetails={roundTripBooking} />);
    const rentersName = getByLabelText("Customer service number");
    expect(rentersName).toBeInTheDocument();
    expect(rentersName).toHaveTextContent("(844) 370-2403");
  });
});

TestComponent.propTypes = {
  bookingDetails: PropTypes.object,
};
