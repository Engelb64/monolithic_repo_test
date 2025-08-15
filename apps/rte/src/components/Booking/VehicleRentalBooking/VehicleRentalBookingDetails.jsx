import { memo, useCallback, useContext, useEffect, useRef } from "react";
import { lowerCase, startCase } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Notifier, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import OneWayIcon from "../../../assets/imgs/arrow_in_circle.svg?react";
import ExpenseDetailsContext from "../../../common/ExpenseDetailsContext";
import { NO_VALUE, SECTION_PROPERTY } from "../../../utils/constants";
import PolicyFormDecorator from "../../PolicyFormDecorator";
import { NoValueLabel } from "../StyledComponents";

const OverlineLabelWrapper = styled(OverlineLabel)`
  margin-right: 0.75em;
`;

const PickupDropOff = styled.div`
  font-size: 0.75rem;
  font-weight: normal;
`;

const FlexRow = styled.div`
  display: flex;
  justify-content: flex-start;
`;

const OneWayIconStyled = styled(OneWayIcon)`
  margin: 0.75rem 1rem;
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

const WrapperRoundTrip = styled.div`
  display: flex;
  flex-direction: column;
`;

const WrapperRoundDate = styled.div`
  display: flex;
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

const VehicleRentalBookingDetails = ({
  bookingDetails,
  bookingDetailsFields,
  updateBooking,
  shouldShowReadOnly,
}) => {
  const { form } = useContext(ExpenseDetailsContext);
  const formRef = useRef(form);

  const { isOOP } = bookingDetails;
  useEffect(() => {
    if (isOOP) {
      formRef.current.setFields({
        [SECTION_PROPERTY.vehicleRental]: { value: [] },
      });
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
    (fieldType) => {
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
              isRoundTrip: false,
              ...field.fieldProps,
              isDisabled: !field?.fieldProps?.isEnabled,
            }}
          />
        </WrapperForm>
      );
    },
    [bookingDetails, bookingDetailsFields, form, handleUpdateField],
  );

  const getDataField = useCallback(
    /**
     * Display a field
     * @param {string} fieldType
     * @param {object} param - property bag
     * @param {string} param.label - label to be displayed
     * @param {string} param.text - text to be displayed
     * @returns
     */
    (fieldType, { label, text }) => {
      const field = getFormField(fieldType);
      const fieldProps = bookingDetailsFields?.find((f) => f.property.includes(fieldType));
      const isVisible = fieldProps && fieldProps?.fieldProps?.isVisible;
      if (!field || !isVisible) {
        return null;
      }

      if (
        fieldProps?.fieldProps?.hasOwnProperty("isEnabled") &&
        fieldProps?.fieldProps?.isEnabled
      ) {
        // field isEnabled, show field control
        return field;
      }

      // read-only field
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
    [getFormField, bookingDetailsFields, shouldShowReadOnly],
  );

  const formatLocation = (city, state, country) =>
    city || state || country ? `${startCase(lowerCase(city))}, ${state}, ${country}` : null;

  const renderLocationsInReadOnly = () => (
    <OverlineLabel
      text={
        <FlexRow>
          <div>
            <div>
              {formatLocation(
                bookingDetails.rentalLocationCity,
                bookingDetails.rentalLocationState,
                bookingDetails.rentalLocationCountry,
              )}
            </div>
            <PickupDropOff>
              Pickup:{" "}
              {bookingDetails.checkoutDate
                ? moment(bookingDetails.checkoutDate).format("MMM DD, Y")
                : "N/A"}
            </PickupDropOff>
          </div>
          <div>
            <OneWayIconStyled />
          </div>
          <div>
            <div>
              {formatLocation(
                bookingDetails.returnCity,
                bookingDetails.returnState,
                bookingDetails.returnCountry,
              )}
            </div>
            <PickupDropOff>
              Return:{" "}
              {bookingDetails.returnDate
                ? moment(bookingDetails.returnDate).format("MMM DD, Y")
                : "N/A"}
            </PickupDropOff>
          </div>
        </FlexRow>
      }
      styleText={{
        fontSize: "1.125rem",
        marginBottom: "1rem",
      }}
      styleLabel={{
        fontSize: "0.75rem",
        fontWeight: 600,
      }}
    />
  );

  const renderLocationsInEditMode = () => (
    <WrapperRoundTrip>
      <WrapperRoundDate>
        {getDataField("checkoutDate", {
          label: "Pickup",
          text:
            bookingDetails.checkoutDate && moment(bookingDetails.checkoutDate).format("MMM DD, Y"),
        })}
        {getDataField("returnDate", {
          label: "Return",
          text: bookingDetails.returnDate && moment(bookingDetails.returnDate).format("MMM DD, Y"),
        })}
      </WrapperRoundDate>
      <WrapperRoundDate>
        {getDataField("rentalLocationCity", {
          label: "Pickup location",
          text: formatLocation(
            bookingDetails.rentalLocationCity,
            bookingDetails.rentalLocationState,
            bookingDetails.rentalLocationCountry,
          ),
        })}
        {getDataField("returnCity", {
          label: "Return location",
          text: formatLocation(
            bookingDetails.returnCity,
            bookingDetails.returnState,
            bookingDetails.returnCountry,
          ),
        })}
      </WrapperRoundDate>
    </WrapperRoundTrip>
  );

  const isLocationsInReadOnly = () => {
    const locationFields = ["checkoutDate", "rentalLocationCity", "returnDate", "returnCity"];
    return locationFields.reduce((acc, fieldId) => {
      const field = bookingDetailsFields?.find((f) => f.property.includes(fieldId));
      if (!field && !shouldShowReadOnly) {
        acc = false;
      }
      if (field?.fieldProps?.isEnabled) {
        acc = !field.fieldProps.isEnabled;
      }
      return acc;
    }, true);
  };

  const renderLocations = () => {
    const areAllFieldsReadOnly = isLocationsInReadOnly();
    if (areAllFieldsReadOnly && shouldShowReadOnly) {
      return renderLocationsInReadOnly();
    }
    return renderLocationsInEditMode();
  };

  if (!bookingDetails) return null;

  return (
    <div data-testid="rental-booking-details">
      <FormStyled>
        {getDataField("renterName", {
          label: "Renter name",
          text: startCase(lowerCase(bookingDetails.renterName)),
        })}
        {getDataField("rentalAgreementNumber", {
          label: "Rental agreement number",
          text: bookingDetails.rentalAgreementNumber,
        })}
        {getDataField("rentalClassName", {
          label: "Car class",
          text: bookingDetails.rentalClassName || bookingDetails.rentalClassID,
        })}
        {renderLocations()}
      </FormStyled>
    </div>
  );
};

VehicleRentalBookingDetails.propTypes = {
  bookingDetails: PropTypes.shape({
    bookingID: PropTypes.string,
    returnState: PropTypes.string,
    rentalRate: PropTypes.number,
    rentalLocationCountry: PropTypes.string,
    rentalLocationCity: PropTypes.string,
    returnCountry: PropTypes.string,
    rentalClassID: PropTypes.string,
    rentalClassName: PropTypes.string,
    rentalAgreementNumber: PropTypes.string,
    rentalLocationState: PropTypes.string,
    returnDate: PropTypes.string,
    checkoutDate: PropTypes.string,
    customerServiceNumber: PropTypes.string,
    returnCity: PropTypes.string,
    rentalRateIndicator: PropTypes.string,
    renterName: PropTypes.string,
    index: PropTypes.number,
    isOOP: PropTypes.bool,
  }),
  bookingDetailsFields: PropTypes.array,
  updateBooking: PropTypes.func,
  shouldShowReadOnly: PropTypes.bool,
};

export default memo(VehicleRentalBookingDetails);
