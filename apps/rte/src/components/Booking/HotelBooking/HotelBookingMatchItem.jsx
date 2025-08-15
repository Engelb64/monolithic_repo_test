import { memo } from "react";
import { lowerCase, startCase } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";

import placeholderCarrier from "../../../assets/imgs/lodging.svg";
import { getCountOfNightsString } from "../../../utils/travel";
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

const HotelBookingMatchItem = ({ hotelBooking, onSelect, selected }) => {
  const { merchantName, arrivalDate, departureDate, renterName, address } = hotelBooking;

  return (
    <MatchItem onClick={onSelect} selected={selected} data-testid="booking-match-item">
      <LogoWrapper>
        <SpotnanaLogoStyled role="img" aria-label="Spotnana logo" />
        <AirlineLogo url={placeholderCarrier} />
      </LogoWrapper>
      <MatchInfo>
        <MatchInfoTop>{merchantName}</MatchInfoTop>
        <MatchInfoBottom>{address.city}</MatchInfoBottom>
      </MatchInfo>
      <MatchInfo>
        <MatchInfoTopLast>
          {arrivalDate ? moment(arrivalDate).format("MMM DD, Y") : "N/A"} &rarr;{" "}
          {departureDate ? moment(departureDate).format("MMM DD, Y") : "N/A"}
        </MatchInfoTopLast>
        <MatchInfoBottomLast>
          {startCase(lowerCase(renterName))} &bull;{" "}
          {getCountOfNightsString(arrivalDate, departureDate) ?? "N/A"}
        </MatchInfoBottomLast>
      </MatchInfo>
      <SelectedIndicatorContainer>
        <CheckIcon type="check" show={selected} />
      </SelectedIndicatorContainer>
    </MatchItem>
  );
};

HotelBookingMatchItem.propTypes = {
  hotelBooking: PropTypes.object,
  onSelect: PropTypes.func,
  selected: PropTypes.bool,
};

export default memo(HotelBookingMatchItem);
