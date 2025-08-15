import { memo, useMemo } from "react";
import { DateTime } from "luxon";
import PropTypes from "prop-types";

import placeholderCarrier from "../../../assets/imgs/car.svg";
import {
  AirlineLogo,
  CheckIcon,
  GroupedMatchItem,
  LogoWrapper,
  MatchInfo,
  MatchInfoBottom,
  MatchInfoTop,
  MatchItem,
  SelectedIndicatorContainer,
  SpotnanaLogoStyled,
} from "../StyledComponents";

const VehicleRentalBookingMatchItem = ({ vehicleRentalBooking, onSelect, selected }) => {
  const { startLocation, endLocation, startDate, endDate } = useMemo(() => {
    if (!vehicleRentalBooking) {
      return {};
    }
    const formatDate = (dateStr, format = "DD") => {
      if (!dateStr) {
        return "N/A";
      }
      return DateTime.fromISO(dateStr).toFormat(format);
    };
    const {
      rentalLocationCity: sc,
      rentalLocationState: ss,
      returnCity: rc,
      returnState: rs,
      checkoutDate,
      returnDate,
    } = vehicleRentalBooking;

    return {
      startLocation: `${sc}, ${ss}`,
      endLocation: `${rc}, ${rs}`,
      startDate: formatDate(checkoutDate),
      endDate: formatDate(returnDate),
    };
  }, [vehicleRentalBooking]);

  return (
    <MatchItem onClick={onSelect} selected={selected} data-testid="booking-match-item">
      <LogoWrapper>
        <SpotnanaLogoStyled role="img" aria-label="Spotnana logo" />
        <AirlineLogo url={placeholderCarrier} />
      </LogoWrapper>
      <MatchInfo>
        <MatchInfoTop>{vehicleRentalBooking.rentalCompany}</MatchInfoTop>
        <MatchInfoBottom>{vehicleRentalBooking.rentalLocationCity}</MatchInfoBottom>
      </MatchInfo>
      <GroupedMatchItem>
        <MatchInfo>
          <MatchInfoTop>{startLocation}</MatchInfoTop>
          <MatchInfoBottom>{startDate}</MatchInfoBottom>
        </MatchInfo>
        <div>→</div>
        <MatchInfo>
          <MatchInfoTop>{endLocation}</MatchInfoTop>
          <MatchInfoBottom>{endDate}</MatchInfoBottom>
        </MatchInfo>
      </GroupedMatchItem>
      <MatchInfo>
        <MatchInfoTop>{vehicleRentalBooking.renterName}</MatchInfoTop>
        <MatchInfoBottom>{vehicleRentalBooking.rentalClassName}</MatchInfoBottom>
      </MatchInfo>
      <SelectedIndicatorContainer>
        <CheckIcon type="check" show={selected} />
      </SelectedIndicatorContainer>
    </MatchItem>
  );
};

VehicleRentalBookingMatchItem.propTypes = {
  vehicleRentalBooking: PropTypes.object,
  onSelect: PropTypes.func,
  selected: PropTypes.bool,
};

export default memo(VehicleRentalBookingMatchItem);
