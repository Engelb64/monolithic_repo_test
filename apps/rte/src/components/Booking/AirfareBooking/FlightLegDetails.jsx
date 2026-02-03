import { memo } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import AirplaneIcon from "../../../assets/imgs/airplane.svg?react";
import placeholderCarrier from "../../../assets/imgs/carrier-placeholder.svg";
import FlightLegForm from "./FlightLegForm";

const AirplaneLegIcon = styled(AirplaneIcon)`
  color: ${Colors.placeholder_gray};
`;

const AirplaneLegIconWrapper = styled.div`
  margin: 0 2rem;
`;

const LegWrapper = styled.div`
  display: flex;
  justify-content: flex-start;
`;

const AirlineLogoWrapper = styled.div`
  width: 4rem;
  display: inline-block;
  position: relative;
`;

const AirlineLogoSpacer = styled.div`
  width: 4rem;
  display: inline-block;
`;

const AirportWrapper = styled.div`
  display: inline-block;
`;

const AirportLine = styled.div`
  font-size: 0.75rem;
  font-weight: normal;
  line-height: 1.25rem;
`;

const LegCard = styled.div`
  margin-top: 0.625rem;
`;

const AirlineLogo = sansProps(styled, { url: true })("div")`
	width: 2.5rem;
	height: 2.5rem;
	left: 0px;
	top: -1rem;
	// this styling should work if we start getting url for logos as well
	background: url(${({ url }) => JSON.stringify(url)});
	background-repeat: no-repeat;
	background-position: center;
	border: 1.25px solid ${Colors.lunar_gray};
	box-sizing: border-box;
	border-radius: 3.75rem;
`;

// TODO: this will map carriers to logo url
const airlineLogos = {};

const lookupAirlineLogo = (carrierCode) => airlineLogos[carrierCode] || placeholderCarrier;

const getAirlineName = (leg) => leg.airlineName || leg.carrierCode;

const getSeatClassName = (leg) => leg.serviceClassName || leg.serviceClassCode;

const FlightLegDetails = ({ bookingDetails, leg, getFormLegField, isRenderForm = true }) => (
  <LegCard>
    <LegWrapper>
      <AirlineLogoWrapper>
        <AirlineLogo url={lookupAirlineLogo(leg.carrierCode)} />
      </AirlineLogoWrapper>
      <AirportWrapper>
        {leg.originAirportCode || "N/A"} &middot;{" "}
        {leg.departureTime ? moment(leg.departureTime, "HH:mm").format("LT") : "N/A"}{" "}
        <AirportLine>{leg.originAirportName || leg.originAirportCode}</AirportLine>
      </AirportWrapper>
      <AirplaneLegIconWrapper>
        <AirplaneLegIcon />
      </AirplaneLegIconWrapper>
      <AirportWrapper>
        {leg.destinationAirportCode || "N/A"} &middot;{" "}
        {leg.arrivalTime ? moment(leg.arrivalTime, "HH:mm").format("LT") : "N/A"}
        <AirportLine>
          {leg.destinationAirportName || leg.destinationAirportCode || "N/A"}
        </AirportLine>
      </AirportWrapper>
    </LegWrapper>
    <AirportLine>
      <AirlineLogoSpacer />
      {[getAirlineName(leg), leg.flightNumber].join(" ")} &middot; {getSeatClassName(leg)} &middot;{" "}
      {leg.flightDuration || "N/A"}
    </AirportLine>
    {bookingDetails.passengerName ? (
      <AirportLine>
        <AirlineLogoSpacer />
        Passenger name: <span>{bookingDetails.passengerName}</span>
      </AirportLine>
    ) : null}
    {isRenderForm && <FlightLegForm getFlightLegsField={getFormLegField} leg={leg} />}
  </LegCard>
);

FlightLegDetails.propTypes = {
  leg: PropTypes.object.isRequired,
  bookingDetails: PropTypes.object.isRequired,
  getFormLegField: PropTypes.func,
  isRenderForm: PropTypes.bool,
};

export default memo(FlightLegDetails);
