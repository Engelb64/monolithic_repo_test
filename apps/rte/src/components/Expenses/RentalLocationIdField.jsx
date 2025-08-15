import { lowerCase, startCase } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, Input } from "@core/ui-legacy";

const { Field } = Form;

const DivStyled = styled.div`
  display: inline-block;
  position: relative;
  margin-right: 0.25em;

  .ant-select-selection {
    height: 3.5rem;
  }

  .ant-select-selection__rendered {
    display: flex;
    justify-content: center;
    padding: 0.5rem;
  }

  .ant-select-search {
    padding-bottom: 1rem !important;
  }
`;

const RentalLocationIdField = ({
  form,
  property,
  onChange,
  isRequired,
  isDisabled,
  isRoundTrip,
  bookingDetails,
}) => {
  const formatLocation = (city = "", state = "", country = "") =>
    city || state || country ? `${startCase(lowerCase(city))}, ${state}, ${country}` : null;
  const index = bookingDetails?.index;
  const id = property + index;
  const initialValue = formatLocation(
    bookingDetails?.rentalLocationCity,
    bookingDetails?.rentalLocationState,
    bookingDetails?.rentalLocationCountry,
  );
  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Enter pickup location",
    "data-testid": property,
    onBlur: (e) => {
      const value = e?.target?.value;
      if (value && value !== initialValue) {
        const splitValue = value.split(",");

        let returnReq = [];
        if (isRoundTrip) {
          returnReq = [
            {
              op: "add",
              path: `/vehicleRental/${index}/returnLocationID`,
              value,
            },
            {
              op: "add",
              path: `/vehicleRental/${index}/returnCity`,
              value: splitValue[0]?.trim() || "",
            },
            {
              op: "add",
              path: `/vehicleRental/${index}/returnState`,
              value: splitValue[1]?.trim() || "",
            },
            {
              op: "add",
              path: `/vehicleRental/${index}/returnCountry`,
              value: splitValue[2]?.trim() || "",
            },
          ];
        }

        onChange(
          [
            {
              op: "add",
              path: `/vehicleRental/${index}/rentalLocationID`,
              value,
            },
            {
              op: "add",
              path: `/vehicleRental/${index}/rentalLocationCity`,
              value: splitValue[0]?.trim() || "",
            },
            {
              op: "add",
              path: `/vehicleRental/${index}/rentalLocationState`,
              value: splitValue[1]?.trim() || "",
            },
            {
              op: "add",
              path: `/vehicleRental/${index}/rentalLocationCountry`,
              value: splitValue[2]?.trim() || "",
            },
            ...returnReq,
          ],
          id,
          initialValue,
        );
      }
    },
  };

  return (
    <DivStyled>
      <Field
        as={Input}
        options={{
          id,
          rules: [
            {
              required: isRequired,
              message: "Please fill the pickup location",
            },
          ],
          initialValue,
        }}
        item={{
          label: isRoundTrip ? "Location (pickup/return)" : "Pickup location",
          form,
        }}
        element={element}
      />
    </DivStyled>
  );
};

RentalLocationIdField.defaultProps = {
  isDisabled: false,
};

RentalLocationIdField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  isRoundTrip: PropTypes.bool,
  bookingDetails: PropTypes.object,
};

export default RentalLocationIdField;
