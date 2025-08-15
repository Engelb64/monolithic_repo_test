import { memo } from "react";
import PropTypes from "prop-types";

const FlightLegForm = ({ leg, getFlightLegsField }) => {
  if (!leg.bookingIndex) {
    leg.bookingIndex = 0;
  }
  if (!leg.index) {
    leg.index = 0;
  }
  return (
    <>
      {leg?.flightNumber ? null : getFlightLegsField("flightNumber", leg)}
      {leg?.serviceClassCode ? null : getFlightLegsField("serviceClassCode", leg)}
      {leg?.departureDate ? null : getFlightLegsField("departureDate", leg)}
      {leg?.departureTime ? null : getFlightLegsField("departureTime", leg)}
      {leg?.originAirportCode ? null : getFlightLegsField("originAirportCode", leg)}
      {leg?.arrivalDate ? null : getFlightLegsField("arrivalDate", leg)}
      {leg?.arrivalTime ? null : getFlightLegsField("arrivalTime", leg)}
      {leg?.destinationAirportCode ? null : getFlightLegsField("destinationAirportCode", leg)}
    </>
  );
};

FlightLegForm.propTypes = {
  leg: PropTypes.object,
  getFlightLegsField: PropTypes.func,
};

export default memo(FlightLegForm);
