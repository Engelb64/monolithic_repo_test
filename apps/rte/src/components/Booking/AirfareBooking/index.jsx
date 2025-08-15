import { useMemo } from "react";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";

import { getFieldsWithData } from "../../../utils/baseExpenseFormFields";
import { MissingBooking } from "../StyledComponents";
import AirfareBookingDetails from "./AirfareBookingDetails";
import AirfareBookingDetailsOOP from "./AirfareBookingDetailsOOP";

const AirfareBooking = ({
  isOOP,
  fields,
  booking,
  tmcInfo,
  updateBooking,
  tmcEnabled,
  shouldShowReadOnly,
}) => {
  const [bookingDetails, hasConnectedTMC, bookingID] = useMemo(() => {
    const details = booking?.airfare?.[0] || {};
    const ID = booking?.ID;

    return [details, !isEmpty(tmcInfo) && tmcEnabled, ID];
  }, [booking, tmcInfo, tmcEnabled]);

  const airfareFields = fields?.find((f) => f._name === "Airfare");

  const bookingDetailsFields = useMemo(
    () => getFieldsWithData("airfare", airfareFields),
    [airfareFields],
  );

  const flightLegsFields = useMemo(
    () => getFieldsWithData("flightLegs", airfareFields),
    [airfareFields],
  );

  const isEditForm = isOOP && booking?.tmc?.tmcName !== "spotnana";

  const AirfareComponent = isEditForm ? AirfareBookingDetailsOOP : AirfareBookingDetails;

  const airfareBookingDetails = useMemo(() => {
    if (airfareFields && !airfareFields?.isVisible) {
      // if we don't have an airfare field assume we are legacy view (non-tmc connected org)
      // but if we do, listen to field
      return null;
    }
    if (booking?.airfare?.length === 0) {
      return (
        <AirfareComponent
          bookingDetails={{
            index: 0,
            bookingID,
            expenseID: booking.expenseID,
            isUnmanaged: booking.isUnmanaged,
            hasLevel2: booking?.transaction?.hasLevel2,
            hasTMC: booking.tmc.hasTMC,
          }}
          flightLegsFields={flightLegsFields}
          bookingDetailsFields={bookingDetailsFields}
          updateBooking={updateBooking}
          shouldShowReadOnly={shouldShowReadOnly}
        />
      );
    }
    return booking?.airfare?.map((airfare, index) => {
      airfare.index = index;
      airfare.bookingID = bookingID;
      airfare.expenseID = booking.expenseID;
      return (
        <AirfareComponent
          key={airfare.ticketNumber + airfare.index}
          bookingDetails={{
            ...airfare,
            isUnmanaged: booking.isUnmanaged,
            hasLevel2: booking?.transaction?.hasLevel2,
            hasTMC: booking?.tmc?.hasTMC,
          }}
          flightLegsFields={flightLegsFields}
          bookingDetailsFields={bookingDetailsFields}
          updateBooking={updateBooking}
          shouldShowReadOnly={shouldShowReadOnly}
        />
      );
    });
  }, [
    booking,
    bookingDetailsFields,
    bookingID,
    flightLegsFields,
    updateBooking,
    airfareFields,
    shouldShowReadOnly,
  ]);

  if (hasConnectedTMC) {
    return (
      <>
        {bookingDetails ? (
          <>{airfareBookingDetails}</>
        ) : (
          <MissingBooking>Booking data not found</MissingBooking>
        )}
      </>
    );
  }

  // if we are not connected to a TMC, we don't need to do anything fancy
  return airfareBookingDetails;
};

AirfareBooking.propTypes = {
  fields: PropTypes.array,
  tmcInfo: PropTypes.object,
  booking: PropTypes.object.isRequired,
  updateBooking: PropTypes.func,
  isOOP: PropTypes.bool,
  tmcEnabled: PropTypes.bool,
  transactionDetails: PropTypes.object,
};

export default AirfareBooking;
