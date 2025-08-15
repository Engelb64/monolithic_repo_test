import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { useLazyQuery } from "react-apollo";

import { GET_BOOKING_MATCHES } from "../../services/graphql/queries";
import ComponentError from "../ComponentError";
import AirfareBookingMatchItem from "./AirfareBooking/AirfareBookingMatchItem";
import HotelBookingMatchItem from "./HotelBooking/HotelBookingMatchItem";
import {
  Button,
  CheckIcon,
  DivStyled,
  ExternalItem,
  Items,
  MatchInfo,
  SelectedIndicatorContainer,
  SpinStyled,
} from "./StyledComponents";
import VehicleRentalBookingMatchItem from "./VehicleRentalBooking/VehicleRentalBookingMatchItem";

const TMCBookingMatcher = ({
  isOOP,
  booking,
  bookingType,
  attachBooking,
  revertToExternal,
  tmcName,
  field,
  transactionDetails,
}) => {
  const type = bookingType || booking?.type;

  const [selected, setSelected] = useState(null);
  const variables = useMemo(() => {
    const query = {
      bookingID: booking.ID,
      tmc: tmcName,
    };

    return query;
  }, [booking.ID, tmcName]);

  const [getData, { data, loading, error }] = useLazyQuery(GET_BOOKING_MATCHES, {
    variables,
    fetchPolicy: "network-only",
  });

  useEffect(() => {
    if (field) {
      getData();
    }
  }, [
    getData,

    booking?.type,
    field,
    transactionDetails?.amount,
    transactionDetails?.createdDateTime,
  ]);

  const top3 = useMemo(() => {
    // presumably tmc bookings will have details (.airfare, .vehicleRental...) but working without examples
    // so filtering
    const bookings = data?.bookingMatches?.matches;

    if (!bookings?.length) {
      return [];
    }

    return bookings
      .filter(
        (b) =>
          !!b[type] &&
          // TODO: revisit after CV3-22424
          b.sourceIDs.find((src) => src.sourceName === tmcName),
      )
      .slice(0, 3);
  }, [data, type, tmcName]);

  if (isOOP && data?.bookingMatches?.matchType === "perfect") {
    const bookingMatchID = top3[0]?.ID;

    if (bookingMatchID) {
      attachBooking(bookingMatchID);
      return null;
    }
  }

  const onConnectBooking = (id) => attachBooking(id);

  if (!field?.isVisible) {
    // depend on field in form to dictate visibility
    return null;
  }

  if (error) {
    return <ComponentError error={error} />;
  }

  if (loading) {
    return <SpinStyled type="loading" />;
  }

  // TODO: This needs to be designed out, there should probably be an empty state
  // if (top3.length === 0) {
  //   return <div>There are currently no bookings to match</div>;
  // }

  const saveSelection = (selectedItem) => {
    switch (selectedItem) {
      case "External":
        revertToExternal();
        break;
      default:
        attachBooking(selectedItem);
        break;
    }
  };

  const renderMatchItems = () =>
    top3.map((item) => {
      switch (type) {
        case "airfare":
          return (
            <AirfareBookingMatchItem
              onSelect={() => setSelected(item.ID)}
              airfareBooking={item.airfare[0]}
              key={item.ID}
              bookingID={item.ID}
              onConnectBooking={onConnectBooking}
              selected={item.ID === selected}
            />
          );
        case "vehicleRental":
          return (
            <VehicleRentalBookingMatchItem
              onSelect={() => setSelected(item.ID)}
              vehicleRentalBooking={item.vehicleRental?.[0]}
              key={item.ID}
              bookingID={item.ID}
              onConnectBooking={onConnectBooking}
              selected={item.ID === selected}
            />
          );
        case "hotel":
          return (
            <HotelBookingMatchItem
              onSelect={() => setSelected(item.ID)}
              hotelBooking={item.hotel?.[0]}
              key={item.ID}
              bookingID={item.ID}
              onConnectBooking={onConnectBooking}
              selected={item.ID === selected}
            />
          );
        default:
          return null;
      }
    });
  // Add external item option
  const renderExternalItem = () => (
    <ExternalItem
      onClick={() => setSelected("External")}
      selected={selected === "External"}
      data-testid="booking-match-item"
    >
      <MatchInfo>This is an external booking</MatchInfo>
      <SelectedIndicatorContainer>
        <CheckIcon type="check" show={selected === "External"} />
      </SelectedIndicatorContainer>
    </ExternalItem>
  );
  // loop over items, and provide ui
  return (
    <div data-testid="tmc-matcher" style={{ marginTop: "2.2rem" }}>
      <div>
        {/** TODO: Find ticket to apply appropriate messaging here */}
        Select a booking to match to this expense or choose external if was booked outside of{" "}
        {tmcName}.
      </div>
      <Items>
        {renderMatchItems()}
        {renderExternalItem()}
      </Items>
      <DivStyled>
        <Button
          type="primary"
          disabled={!selected}
          onClick={() => saveSelection(selected)}
          data-testid="button-selection"
        >
          {selected ? "Save selection" : "Select booking"}
        </Button>
      </DivStyled>
    </div>
  );
};

TMCBookingMatcher.propTypes = {
  isOOP: PropTypes.bool,
  booking: PropTypes.object,
  bookingType: PropTypes.string,
  attachBooking: PropTypes.func,
  revertToExternal: PropTypes.func,
  tmcName: PropTypes.string,
  field: PropTypes.object.isRequired,
  transactionDetails: PropTypes.object,
};

TMCBookingMatcher.defaultProps = {
  tmcName: "spotnana",
};

export default TMCBookingMatcher;
