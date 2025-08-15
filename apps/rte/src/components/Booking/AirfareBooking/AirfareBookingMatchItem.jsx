import { memo, useMemo } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";

import { lookupAirlineLogo } from "../../../utils/travel";
import {
  AirlineLogo,
  CheckIcon,
  LogoWrapper,
  MatchInfo,
  MatchInfoBottom,
  MatchInfoBottomLast,
  MatchInfoTop,
  MatchInfoTopLast,
  MatchItem,
  SelectedIndicatorContainer,
  SpotnanaLogoStyled,
} from "../StyledComponents";

const AirfareBookingMatchItem = ({ airfareBooking, onSelect, selected }) => {
  const [leg, airlineLogo] = useMemo(() => {
    // TODO: determine if just show first leg, or what?
    const flightLeg = airfareBooking?.flightLegs?.[0];
    const logo = lookupAirlineLogo(flightLeg?.carrierCode);
    return [flightLeg, logo];
  }, [airfareBooking]);

  return (
    <MatchItem onClick={onSelect} selected={selected} data-testid="booking-match-item">
      <LogoWrapper>
        <SpotnanaLogoStyled role="img" aria-label="Spotnana logo" />
        <AirlineLogo url={airlineLogo} />
      </LogoWrapper>
      <MatchInfo>
        <MatchInfoTop>
          {leg.originAirportCode} &rarr; {leg.destinationAirportCode}
        </MatchInfoTop>
        <MatchInfoBottom>{leg.airlineName || airfareBooking.issuingCarrierName}</MatchInfoBottom>
      </MatchInfo>
      <MatchInfo>
        <MatchInfoTop>
          {leg.departureTime ? moment(leg.departureTime, "HH:mm").format("LT") : "N/A"} &rarr;{" "}
          {leg.arrivalTime ? moment(leg.arrivalTime, "HH:mm").format("LT") : "N/A"}
        </MatchInfoTop>
        <MatchInfoBottom>
          {leg.travelDate ? moment(leg.travelDate).format("MMM DD, Y") : "N/A"}
        </MatchInfoBottom>
      </MatchInfo>
      <MatchInfo>
        <MatchInfoTopLast>{airfareBooking.passengerName}</MatchInfoTopLast>
        <MatchInfoBottomLast>
          {[
            leg.carrierCode,
            leg.flightNumber || "Flight number N/A",
            "·",
            leg.serviceClassName,
          ].join(" ")}
        </MatchInfoBottomLast>
      </MatchInfo>
      <SelectedIndicatorContainer>
        <CheckIcon type="check" show={selected} />
      </SelectedIndicatorContainer>
    </MatchItem>
  );
};

AirfareBookingMatchItem.propTypes = {
  airfareBooking: PropTypes.object,
  onSelect: PropTypes.func,
  selected: PropTypes.bool,
};

export default memo(AirfareBookingMatchItem);
