import { memo, useCallback, useContext, useEffect, useRef } from "react";
import { lowerCase, startCase } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Notifier, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ExpenseDetailsContext from "../../../common/ExpenseDetailsContext";
import { NO_VALUE, SECTION_PROPERTY } from "../../../utils/constants";
import { getCountOfNightsString } from "../../../utils/travel";
import PolicyFormDecorator from "../../PolicyFormDecorator";
import { NoValueLabel } from "../StyledComponents";

const OverlineLabelWrapper = styled(OverlineLabel)`
  margin-right: 0.75rem;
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

const WrapperForm = styled.div`
  margin-bottom: 1rem;
`;

const WrapperHotel = styled.div`
  display: flex;
  flex-direction: column;
  margin-bottom: 1rem;
`;
WrapperHotel.Text = styled.div`
  font-size: 1.125rem;
  font-weight: 600;
`;
WrapperHotel.Info = styled.div`
  font-size: 0.75rem;
  font-weight: 400;
`;

const WrapperText = styled.div`
  font-size: 0.75rem;
  margin-bottom: 1rem;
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

const HotelBookingDetails = ({ bookingDetails, bookingDetailsFields, updateBooking }) => {
  const { form } = useContext(ExpenseDetailsContext);
  const formRef = useRef(form);

  const { isOOP } = bookingDetails;
  useEffect(() => {
    if (isOOP) {
      formRef.current.setFields({ [SECTION_PROPERTY.hotel]: { value: [] } });
    }
  }, [isOOP]);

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

  const getFormField = useCallback(
    (fieldType, label) => {
      const field = bookingDetailsFields?.find((f) => f.property.includes(fieldType));

      if (!fieldType || !field) {
        return null;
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
              label,
              ...field.fieldProps,
            }}
          />
        </WrapperForm>
      );
    },
    [bookingDetails, bookingDetailsFields, form, handleUpdateField],
  );

  const getDataField = useCallback(
    (fieldType, { label, text }) => {
      const field = getFormField(fieldType, label);
      const props = bookingDetailsFields?.find((f) => f.property.includes(fieldType));

      if (!field) {
        return null;
      }

      if (props?.fieldProps?.hasOwnProperty("isEnabled") && props?.fieldProps?.isEnabled) {
        return field;
      }

      return (
        <OverlineLabelWrapper
          label={label}
          text={text || <NoValueLabel>{NO_VALUE}</NoValueLabel>}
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
    },
    [getFormField, bookingDetailsFields],
  );

  const getCountOfNights = useCallback(
    () => (
      <WrapperText>
        {getCountOfNightsString(bookingDetails.checkInDate, bookingDetails.checkOutDate)}
      </WrapperText>
    ),
    [bookingDetails.checkInDate, bookingDetails.checkOutDate],
  );

  const showNightCount = () => {
    const checkInDateField = bookingDetailsFields?.find((f) => f.property.includes("checkInDate"));
    const checkOutDateField = bookingDetailsFields?.find((f) =>
      f.property.includes("checkOutDate"),
    );

    if (!checkInDateField || !checkInDateField.data.isVisible) {
      return false;
    }
    if (!checkOutDateField || !checkOutDateField.data.isVisible) {
      return false;
    }
    return true;
  };

  if (!bookingDetails) return null;

  return (
    <div data-testid="hotel-booking-details">
      <FormStyled>
        {getDataField("renterName", {
          label: "Guest name",
          text: startCase(lowerCase(bookingDetails.renterName)),
        })}
        {getDataField("folioName", {
          label: "Folio number",
          text: bookingDetails.folioName,
        })}
        {getDataField("checkInDate", {
          label: "Check-in",
          text:
            bookingDetails.checkInDate && moment(bookingDetails.checkInDate).format("MMM DD, Y"),
        })}
        {getDataField("checkOutDate", {
          label: "Check-out",
          text:
            bookingDetails.checkOutDate && moment(bookingDetails.checkOutDate).format("MMM DD, Y"),
        })}
        {showNightCount() && getCountOfNights()}
      </FormStyled>
    </div>
  );
};

HotelBookingDetails.propTypes = {
  bookingDetails: PropTypes.shape({
    index: PropTypes.number,
    bookingID: PropTypes.string,
    roomTax: PropTypes.number,
    roomRate: PropTypes.string,
    propertyPhoneNumber: PropTypes.string,
    customerServiceNumber: PropTypes.string,
    folioName: PropTypes.string,
    renterName: PropTypes.string,
    merchantName: PropTypes.string,
    arrivalDate: PropTypes.string,
    departureDate: PropTypes.string,
    checkInDate: PropTypes.string,
    checkOutDate: PropTypes.string,
    checkInTime: PropTypes.string,
    checkOutTime: PropTypes.string,
    address: PropTypes.shape({
      address: PropTypes.string,
      address1: PropTypes.string,
      address2: PropTypes.string,
      city: PropTypes.string,
      country: PropTypes.string,
      postalCode: PropTypes.string,
      state: PropTypes.string,
    }),
    isOOP: PropTypes.bool,
  }),
  bookingDetailsFields: PropTypes.array,
  updateBooking: PropTypes.func,
};

export default memo(HotelBookingDetails);
