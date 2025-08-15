import { render } from "@testing-library/react";
import moment from "moment-timezone";
import PropTypes from "prop-types";

import AirfareBookingDetails from "../AirfareBookingDetails";

const simpleBooking = {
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
      travelDate: "2021-03-30",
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
};

const multilegBooking = {
  passengerName: "ROLANDS/HENRY MR",
  ticketNumber: "00121000000007",
  totalFees: 0,
  totalFare: 5600,
  totalTaxes: 0,
  flightLegs: [
    {
      destinationAirportCode: "CLT",
      fare: 0,
      originAirportCode: "RIC",
      travelDate: "2021-04-27",
      carrierCode: "AA",
      fee: 0,
      fareBasisCode: "V8AHZNN1/ALVI",
      StopOverCode: "O",
      serviceClassCode: "C",
      flightNumber: "748",
    },
    {
      departureTime: "15:06:00",
      destinationAirportCode: "MSP",
      fare: 0,
      originAirportCode: "CLT",
      travelDate: "2021-04-28",
      arrivalTime: "16:57:00",
      carrierCode: "AA",
      fee: 0,
      fareBasisCode: "V8AHZNN1/ALVI",
      StopOverCode: "X",
      serviceClassCode: "C",
      flightNumber: "2885",
    },
  ],
  issuingCarrier: "001",
  issueDate: "2021-04-17",
};

const roundTrip = {
  passengerName: "ROLANDS/HENRY MR",
  ticketNumber: "00121000000007",
  totalFees: 0,
  totalFare: 5600,
  totalTaxes: 0,
  flightLegs: [
    {
      destinationAirportCode: "CLT",
      fare: 0,
      originAirportCode: "RIC",
      travelDate: "2021-04-27",
      carrierCode: "AA",
      fee: 0,
      fareBasisCode: "V8AHZNN1/ALVI",
      StopOverCode: "O",
      serviceClassCode: "C",
      flightNumber: "748",
    },
    {
      departureTime: "15:06:00",
      destinationAirportCode: "MSP",
      fare: 0,
      originAirportCode: "CLT",
      travelDate: "2021-04-27",
      arrivalTime: "16:57:00",
      carrierCode: "AA",
      fee: 0,
      fareBasisCode: "V8AHZNN1/ALVI",
      StopOverCode: "X",
      serviceClassCode: "C",
      flightNumber: "2885",
    },
    {
      departureTime: "08:06:00",
      destinationAirportCode: "RIC",
      fare: 0,
      originAirportCode: "MSP",
      travelDate: "2021-04-30",
      arrivalTime: "12:00:00",
      carrierCode: "AA",
      fee: 0,
      fareBasisCode: "V8AHZNN1/ALVI",
      StopOverCode: "X",
      serviceClassCode: "C",
      flightNumber: "2885",
    },
  ],
  issuingCarrier: "001",
  issueDate: "2021-04-17",
};

const testID = "airfare-booking-details";

const TestComponent = ({ bookingDetails }) => (
  <AirfareBookingDetails bookingDetails={bookingDetails} />
);

describe("AirfareBookingDetails component", () => {
  it("should render if bookingDetails is provided", () => {
    const { getByTestId } = render(<TestComponent bookingDetails={simpleBooking} />);
    expect(getByTestId(testID)).toBeInTheDocument();
  });

  it("should render multiple legs if present", () => {
    const { getByText } = render(<TestComponent bookingDetails={multilegBooking} />);
    const legs = multilegBooking.flightLegs;
    legs.forEach((leg) => {
      // NOTE: carrierCode will be changed to wherever we are putting airline name.
      // test should be updated when that change is made
      const flight = `${leg.carrierCode} ${leg.flightNumber}`;
      const flightText = getByText(new RegExp(flight, "gi"));
      expect(flightText).toBeInTheDocument();
    });
  });

  it("should display issue date as MM DD, Y", () => {
    const { getByText } = render(<TestComponent bookingDetails={simpleBooking} />);

    const formatted = moment(simpleBooking.issueDate).format("MMM DD, Y");
    // one for group, one for leg
    expect(getByText(formatted)).toBeInTheDocument();
  });

  it("should display travel date as MM DD, Y", () => {
    const { getAllByText } = render(<TestComponent bookingDetails={simpleBooking} />);
    const leg = simpleBooking.flightLegs[0];
    const formatted = moment(leg.travelDate).format("MMM DD, Y");
    // one for group, one for leg
    expect(getAllByText(formatted).length).toBe(2);
  });

  it("should group legs by date", () => {
    const { getAllByText } = render(<TestComponent bookingDetails={roundTrip} />);
    const to = roundTrip.flightLegs[0];
    const toDate = moment(to.travelDate).format("MMM DD, Y");
    const from = roundTrip.flightLegs[2];
    const fromDate = moment(from.travelDate).format("MMM DD, Y");
    // 1 for group, 2 legs
    expect(getAllByText(toDate).length).toBe(3);
    // 1 for group, 1 leg
    expect(getAllByText(fromDate).length).toBe(2);
  });

  it("should display times with AM/PM", () => {
    const { getByText } = render(<TestComponent bookingDetails={simpleBooking} />);
    const leg = simpleBooking.flightLegs[0];
    const formattedDepartureTime = moment(leg.departureTime, "HH:mm").format("LT"); // 8:55 AM
    const formattedArrivalTime = moment(leg.arrivalTime, "HH:mm").format("LT"); // 4:57 PM

    const departureRegex = new RegExp(formattedDepartureTime, "gi");
    const arrivalRegex = new RegExp(formattedArrivalTime, "gi");
    expect(getByText(departureRegex)).toBeInTheDocument();
    expect(getByText(arrivalRegex)).toBeInTheDocument();
  });
});

TestComponent.propTypes = {
  bookingDetails: PropTypes.object,
};
