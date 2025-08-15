import { memo, useCallback, useContext, useMemo } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Notifier, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ExpenseDetailsContext from "../../../common/ExpenseDetailsContext";
import { NO_VALUE } from "../../../utils/constants";
import PolicyFormDecorator from "../../PolicyFormDecorator";
import { NoValueLabel } from "../StyledComponents";
import FlightLegDetails from "./FlightLegDetails";
import FlightLegForm from "./FlightLegForm";

const WrapperForm = styled.div`
  margin-bottom: 1rem;
`;

const dropDownStyle = `
    color: ${Colors.midnight} !important;
    background-color: ${Colors.sky};
    border-radius: 0.25rem;
`;
const iconStyle = `
    color: ${Colors.link_blue};
    font-size: 1rem;
`;

const FormStyled = styled.div`
  max-width: 54.5625rem !important;
  width: 100%;
  margin-top: 1.5rem !important;
  display: flex;
  flex-direction: column;

  .ant-form-item-label {
    font-weight: 700;
  }

  .ant-form-item {
    padding-bottom: 0;
    margin-bottom: 0 !important;
    max-width: 27.375rem !important;

    input,
    .ant-input-number,
    .ant-select-selection {
      border-radius: 0.25rem !important;
    }

    li.ant-select-selection__choice {
      background-color: ${Colors.sky} !important;
      border-radius: 6.25rem !important;
      color: ${Colors.classic_blue};
      border-color: ${Colors.white} !important;
      display: flex;
      align-items: center;

      i {
        color: ${Colors.classic_blue};
        vertical-align: 0.063rem !important;
      }
    }
  }

  .ant-select-lg {
    width: 18.75rem !important;
  }

  .ant-calendar-picker-icon {
    line-height: 0;
  }

  .ant-input {
    width: 18.75rem;
  }

  .ant-calendar-picker-input {
    width: 11.063rem;
  }

  .ant-select-selection {
    font-weight: normal;
  }

  .ant-select-dropdown {
    li {
      font-weight: normal !important;
      padding-top: 0.563rem;
      padding-bottom: 0.563rem;

      &:hover {
        ${dropDownStyle};
        .anticon {
          ${iconStyle};
        }
      }
    }

    li.ant-select-dropdown-menu-item-selected {
      ${dropDownStyle};
      font-weight: 600 !important;

      .anticon {
        ${iconStyle};
      }
    }
  }

  .ant-input-number-disabled {
    background: ${Colors.bg_gray};
  }

  .ant-select-disabled {
    .ant-select-selection__choice__remove {
      display: block;
    }

    .ant-select-selection {
      background: ${Colors.bg_gray};
    }

    li.ant-select-selection__choice {
      background-color: ${Colors.cool_gray} !important;
      border-radius: 6.25rem !important;
      color: ${Colors.monumental};
      border-color: ${Colors.fog_gray} !important;
      display: flex;
      align-items: center;
      padding-right: 1.25rem;

      i {
        color: ${Colors.monumental};
        vertical-align: 0.063rem !important;
      }
    }
  }
`;

const OverlineLabelWrapper = styled(OverlineLabel)`
  margin-right: 0.75rem;
`;

/**
 * Display a read-only data field
 * @param {object} param - property bag
 * @param {string} param.label - label to be displayed
 * @param {string} param.value - value to be displayed
 * @returns
 */
const renderNonEditableField = (label, value = "") => (
  <OverlineLabelWrapper
    label={label}
    text={value || <NoValueLabel>{NO_VALUE}</NoValueLabel>}
    styleText={{
      fontWeight: 600,
      fontSize: "1rem",
      marginBottom: "1rem",
    }}
    styleLabel={{
      fontWeight: 600,
      fontSize: "0.75rem",
    }}
  />
);

const AirfareBookingDetails = ({
  bookingDetails,
  flightLegsFields,
  updateBooking,
  bookingDetailsFields,
  shouldShowReadOnly,
}) => {
  const { form } = useContext(ExpenseDetailsContext);
  const handleUpdateField = useCallback(
    async (res) => {
      try {
        await updateBooking({
          variables: { input: res },
        });
      } catch {
        Notifier.notification({
          type: "error",
          message: "Changes save",
          description: "Booking info has not been updated.",
        });
      }
    },
    [updateBooking],
  );

  const groupedByDate = useMemo(
    () =>
      bookingDetails?.flightLegs?.reduce((acc, leg, index) => {
        leg.index = index;
        leg.bookingIndex = bookingDetails.index;
        const key = leg.departureDate;
        if (acc[key]) {
          acc[key].push(leg);
        } else {
          acc[key] = [leg];
        }
        return acc;
      }, {}),
    [bookingDetails],
  );

  const isRenderForm = useMemo(
    () => bookingDetailsFields.some((item) => item.fieldProps.isEnabled),
    [bookingDetailsFields],
  );

  const getFlightLegsField = useCallback(
    /**
     * Get a UI element for FlightLegField
     * @param {string} fieldType
     * @param {object} flightLeg
     * @param {string} value
     * @returns
     */
    (fieldType, flightLeg, value) => {
      const field = flightLegsFields?.find((f) => f.property.includes(fieldType));
      // hasManualBookingMatching checks whether to show legacy view or fresh new UI
      if (!fieldType || !field) {
        return null;
      }

      if (field.fieldProps?.hasOwnProperty("isEnabled") && !field.fieldProps.isEnabled) {
        return renderNonEditableField(field.label, value);
      }

      if (!flightLeg) {
        flightLeg = {
          index: 0,
          bookingIndex: bookingDetails.index,
        };
      }

      return (
        <WrapperForm>
          <PolicyFormDecorator
            key={field.property + flightLeg?.bookingIndex + flightLeg?.index}
            property={field.property}
            as={field.component}
            onChange={handleUpdateField}
            componentProps={{
              form,
              data: field.data,
              flightLeg,
              ...field.fieldProps,
              isDisabled: !field?.fieldProps?.isEnabled,
            }}
          />
        </WrapperForm>
      );
    },
    [flightLegsFields, handleUpdateField, form, bookingDetails.index],
  );

  const getFormField = useCallback(
    (fieldType, value, fallbackLabel) => {
      const field = bookingDetailsFields?.find((f) => f.property.includes(fieldType));

      if (!fieldType || (!field && !shouldShowReadOnly)) {
        return null;
      }

      if (!field) {
        // legacy data view, just display data to support pre-travel product view
        return renderNonEditableField(fallbackLabel, value);
      }

      if (field.fieldProps?.hasOwnProperty("isEnabled") && !field.fieldProps.isEnabled) {
        return renderNonEditableField(field.label, value);
      }

      return (
        <WrapperForm>
          <PolicyFormDecorator
            key={field.property + bookingDetails.index}
            property={field.property}
            as={field.component}
            onChange={handleUpdateField}
            componentProps={{
              form,
              data: field.data,
              bookingDetails,
              ...field.fieldProps,
            }}
          />
        </WrapperForm>
      );
    },
    [bookingDetails, bookingDetailsFields, form, handleUpdateField],
  );

  if (!bookingDetails) return null;
  return (
    <div data-testid="airfare-booking-details">
      {shouldShowReadOnly ? (
        <FormStyled>
          {/** TODO: these fields are ordered different on different screens, and different order than form, re-visit if want to just render what in form */}
          {getFormField(
            "issueDate",
            bookingDetails.issueDate && moment(bookingDetails.issueDate).format("MMM DD, Y"),
            "Booked on",
          )}
          {bookingDetails.hasLevel2 || bookingDetails.hasTMC ? (
            <>
              {getFormField("ticketNumber", bookingDetails.ticketNumber, "Ticket number")}
              {getFormField("passengerName", bookingDetails.passengerName, "Passenger name")}
            </>
          ) : null}
          {getFormField("issuingCarrier", bookingDetails.issuingCarrierName, "Issuing carrier")}

          {bookingDetails?.flightLegs?.length ? (
            Object.keys(groupedByDate).map((key) => (
              <OverlineLabel
                key={key}
                label={key === "null" ? "" : `Flight date: ${moment(key).format("MMM DD, Y")}`}
                text={groupedByDate[key].map((leg) => (
                  <FlightLegDetails
                    leg={leg}
                    key={`${leg.flightNumber}-${leg.departureDate}`}
                    bookingDetails={bookingDetails}
                    getFormLegField={getFlightLegsField}
                    isRenderForm={isRenderForm}
                  />
                ))}
                styleLabel={{
                  fontSize: "0.75rem",
                  fontWeight: "600",
                  marginBottom: "1rem",
                }}
              />
            ))
          ) : (
            <FlightLegForm getFlightLegsField={getFlightLegsField} leg={{}} />
          )}
        </FormStyled>
      ) : null}
    </div>
  );
};

AirfareBookingDetails.propTypes = {
  bookingDetails: PropTypes.object,
  flightLegsFields: PropTypes.array,
  updateBooking: PropTypes.func,
  bookingDetailsFields: PropTypes.array,
  shouldShowReadOnly: PropTypes.bool,
};

export default memo(AirfareBookingDetails);
