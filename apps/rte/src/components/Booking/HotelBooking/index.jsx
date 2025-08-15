import { useMemo } from "react";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";

import { getFieldsWithData } from "../../../utils/baseExpenseFormFields";
import { MissingBooking } from "../StyledComponents";
import HotelBookingDetails from "./HotelBookingDetails";

const HotelBooking = ({ isOOP, fields, booking, tmcInfo, updateBooking, tmcEnabled }) => {
  const [bookingDetails, hasConnectedTMC, bookingID] = useMemo(() => {
    const details = booking?.hotel?.[0] || {};
    const ID = booking?.ID;

    return [details, !isEmpty(tmcInfo) && tmcEnabled, ID];
  }, [booking, tmcInfo, tmcEnabled]);

  const hotelFields = fields?.find((f) => f._name === "Lodging");
  const bookingDetailsFields = useMemo(
    () => getFieldsWithData("hotel", hotelFields),
    [hotelFields],
  );

  const hotelBookingDetails = useMemo(() => {
    if ((hotelFields && !hotelFields?.isVisible) || !hotelFields) {
      // if we don't have an field assume we are legacy view (non-tmc connected org) so proceed
      // but if we do, listen to field
      return null;
    }

    if (booking?.hotel?.length === 0) {
      return (
        <HotelBookingDetails
          bookingDetails={{
            index: 0,
            bookingID,
            expenseID: booking.expenseID,
            isOOP,
          }}
          bookingDetailsFields={bookingDetailsFields}
          updateBooking={updateBooking}
        />
      );
    }
    return booking?.hotel?.map((hotel, index) => {
      hotel.index = index;
      hotel.bookingID = bookingID;
      hotel.expenseID = booking.expenseID;
      hotel.isOOP = isOOP;
      return (
        <HotelBookingDetails
          key={hotel.folioName}
          bookingDetails={hotel}
          bookingDetailsFields={bookingDetailsFields}
          updateBooking={updateBooking}
        />
      );
    });
  }, [booking, bookingID, updateBooking, bookingDetailsFields, isOOP, hotelFields]);

  if (hasConnectedTMC) {
    return (
      <>
        {bookingDetails ? (
          <>{hotelBookingDetails}</>
        ) : (
          <MissingBooking>Booking data not found</MissingBooking>
        )}
      </>
    );
  }

  // if we are not connected to a TMC, we don't need to do anything fancy
  return hotelBookingDetails;
};

HotelBooking.propTypes = {
  isOOP: PropTypes.bool,
  fields: PropTypes.array,
  tmcInfo: PropTypes.object,
  booking: PropTypes.object.isRequired,
  updateBooking: PropTypes.func,
  tmcEnabled: PropTypes.bool,
  transactionDetails: PropTypes.object,
};

export default HotelBooking;
