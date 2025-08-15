import { memo, useCallback, useContext, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Notifier, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AirplaneIcon from "../../../assets/imgs/airplane.svg?react";
import ExpenseDetailsContext from "../../../common/ExpenseDetailsContext";
import { NO_VALUE, SECTION_PROPERTY } from "../../../utils/constants";
import PolicyFormDecorator from "../../PolicyFormDecorator";
import { NoValueLabel } from "../StyledComponents";

const WrapperForm = styled.div`
  margin-bottom: 1rem;
  width: 100%;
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

const Separator = styled.div`
  border-bottom: 1px solid ${Colors.cool_gray};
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
    width: 100% !important;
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

const AirplaneLegIcon = styled(AirplaneIcon)`
  color: ${Colors.placeholder_gray};
  margin: 0 1.125rem;
  width: 3.125rem;
`;

const AirplaneLegWrapper = styled.div`
  display: flex;
  align-items: center;
`;

const BlockWrapper = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  align-self: flex-start;
`;

const LineWrapper = styled.div`
  display: flex;
`;

const OverlineLabelWrapper = styled(OverlineLabel)`
  margin-right: 0.75rem;
`;

const AirfareBookingDetailsOOP = ({
  bookingDetails,
  flightLegsFields,
  bookingDetailsFields,
  updateBooking,
}) => {
  const { form } = useContext(ExpenseDetailsContext);
  const formRef = useRef(form);

  useEffect(() => {
    formRef.current.setFields({ [SECTION_PROPERTY.airfare]: { value: [] } });
  }, []);

  const handleUpdateField = useCallback(
    async (res, id, initialValue) => {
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
        form.setFieldsValue({ [id]: initialValue });
      }
    },
    [updateBooking, form],
  );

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

  const getFormField = useCallback(
    (fieldType, value) => {
      const field = bookingDetailsFields?.find((f) => f.property.includes(fieldType));

      if (!fieldType || !field) {
        return null;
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

  const getFlightLegsField = useCallback(
    (fieldType, flightLeg, value) => {
      const field = flightLegsFields?.find((f) => f.property.includes(fieldType));

      if (!fieldType || !field) {
        return null;
      }

      if (field.fieldProps?.hasOwnProperty("isEnabled") && !field.fieldProps.isEnabled) {
        return renderNonEditableField(field.label, value);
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
            }}
          />
        </WrapperForm>
      );
    },
    [flightLegsFields, handleUpdateField, form],
  );

  if (!bookingDetails) return null;

  if (!bookingDetails?.flightLegs?.length) {
    bookingDetails.flightLegs = [{}];
  }

  return (
    <div data-testid="airfare-booking-details">
      <FormStyled>
        {getFormField("ticketNumber", bookingDetails.ticketNumber)}
        {getFormField("issueDate", bookingDetails.issueDate)}
        {getFormField("passengerName", bookingDetails.passengerName)}
        {getFormField("issuingCarrier", bookingDetails.issuingCarrierName)}
        {bookingDetails.flightLegs.map((flightLeg, index) => {
          flightLeg.index = index;
          flightLeg.bookingIndex = bookingDetails.index;
          return (
            <div key={index + bookingDetails.index}>
              {index > 0 ? <Separator /> : null}
              {getFlightLegsField("flightNumber", flightLeg, flightLeg.flightNumber)}
              {getFlightLegsField("serviceClassCode", flightLeg, flightLeg.serviceClassName)}
              <AirplaneLegWrapper>
                <BlockWrapper>
                  {getFlightLegsField("originAirportCode", flightLeg, flightLeg.originAirportName)}
                  <LineWrapper>
                    {getFlightLegsField("departureDate", flightLeg, flightLeg.departureDate)}
                    {getFlightLegsField("departureTime", flightLeg, flightLeg.departureTime)}
                  </LineWrapper>
                </BlockWrapper>
                {bookingDetails.isUnmanaged ? <AirplaneLegIcon /> : null}
                <BlockWrapper>
                  {getFlightLegsField(
                    "destinationAirportCode",
                    flightLeg,
                    flightLeg.destinationAirportName,
                  )}
                  <LineWrapper>
                    {getFlightLegsField("arrivalDate", flightLeg, flightLeg.arrivalDate)}
                    {getFlightLegsField("arrivalTime", flightLeg, flightLeg.arrivalTime)}
                  </LineWrapper>
                </BlockWrapper>
              </AirplaneLegWrapper>
            </div>
          );
        })}
      </FormStyled>
    </div>
  );
};

AirfareBookingDetailsOOP.propTypes = {
  bookingDetails: PropTypes.object,
  flightLegsFields: PropTypes.array,
  bookingDetailsFields: PropTypes.array,
  updateBooking: PropTypes.func,
};

export default memo(AirfareBookingDetailsOOP);
