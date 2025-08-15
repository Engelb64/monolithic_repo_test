import { useMemo } from "react";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";

import { getFieldsWithData } from "../../../utils/baseExpenseFormFields";
import { MissingBooking } from "../StyledComponents";
import VehicleRentalBookingDetails from "./VehicleRentalBookingDetails";

const VehicleRentalBooking = ({
  isOOP,
  fields,
  booking,
  tmcInfo,
  tmcEnabled,
  updateBooking,
  shouldShowReadOnly,
}) => {
  const [bookingDetails, hasConnectedTMC, bookingID] = useMemo(() => {
    const details = booking?.vehicleRental?.[0] || {};
    const ID = booking?.ID;

    return [details, !isEmpty(tmcInfo) && tmcEnabled, ID];
  }, [booking, tmcInfo, tmcEnabled]);

  const vehicleRentalFields = fields?.find((f) => f._name === "Car rental");
  const bookingDetailsFields = useMemo(
    () => getFieldsWithData("vehicleRental", vehicleRentalFields),
    [vehicleRentalFields],
  );

  const vehicleRentalBookingDetails = useMemo(() => {
    if (vehicleRentalFields && !vehicleRentalFields?.isVisible) {
      // if we don't have an field assume we are legacy view (non-tmc connected org) so proceed
      // but if we do, listen to field
      return null;
    }

    if (booking?.vehicleRental?.length === 0) {
      return (
        <VehicleRentalBookingDetails
          bookingDetails={{
            index: 0,
            bookingID,
            expenseID: booking.expenseID,
            isOOP,
          }}
          bookingDetailsFields={bookingDetailsFields}
          updateBooking={updateBooking}
          shouldShowReadOnly={shouldShowReadOnly}
        />
      );
    }
    return booking?.vehicleRental?.map((rental, index) => {
      rental.index = index;
      rental.bookingID = bookingID;
      rental.expenseID = booking.expenseID;
      rental.isOOP = isOOP;
      return (
        <VehicleRentalBookingDetails
          key={rental.rentalAgreementNumber}
          bookingDetails={rental}
          bookingDetailsFields={bookingDetailsFields}
          updateBooking={updateBooking}
          shouldShowReadOnly={shouldShowReadOnly}
        />
      );
    });
  }, [
    vehicleRentalFields,
    booking,
    bookingID,
    isOOP,
    bookingDetailsFields,
    updateBooking,
    shouldShowReadOnly,
  ]);

  if (hasConnectedTMC) {
    return (
      <>
        {bookingDetails ? (
          <>{vehicleRentalBookingDetails}</>
        ) : (
          <MissingBooking>Booking data not found</MissingBooking>
        )}
      </>
    );
  }

  // if we are not connected to a TMC, we don't need to do anything fancy
  return vehicleRentalBookingDetails;
};

VehicleRentalBooking.propTypes = {
  isOOP: PropTypes.bool,
  fields: PropTypes.array,
  tmcInfo: PropTypes.object,
  booking: PropTypes.object.isRequired,
  updateBooking: PropTypes.func,
  tmcEnabled: PropTypes.bool,
  transactionDetails: PropTypes.object,
};

export default VehicleRentalBooking;
