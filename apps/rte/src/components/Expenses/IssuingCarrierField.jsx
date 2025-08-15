import gql from "graphql-tag";
import PropTypes from "prop-types";

import { Form } from "@core/ui-legacy";

import DataSelector from "../DataSelector";

const { Field } = Form;

export const AIRLINES = gql`
  query airlines {
    airlines {
      accountCode
      airlineName
    }
  }
`;

const IssuingCarrierField = ({
  form,
  property,
  isRequired,
  onChange,
  isDisabled,
  bookingDetails,
}) => {
  const id = property + bookingDetails.index;
  const initialValue = bookingDetails?.issuingCarrierName || "N/A";

  const element = {
    size: "large",
    allowClear: !isRequired,
    disabled: isDisabled,
    placeholder: "Add issuing carrier",
    query: AIRLINES,
    queryDataField: "airlines",
    optionKey: "accountCode",
    optionValue: "airlineName",
    "data-testid": property,
    onSelect: (code, items) => {
      const value = items?.find((item) => item.accountCode === code);
      if (value && value !== bookingDetails?.issuingCarrierName) {
        onChange(
          [
            {
              op: "add",
              path: `/airfare/${bookingDetails.index}/issuingCarrier`,
              value: value.accountCode,
            },
          ],
          id,
          initialValue,
        );
      }
    },
  };
  return (
    <div>
      <Field
        as={DataSelector}
        options={{
          id,
          rules: [
            {
              required: isRequired,
              message: "Please fill the issuing carrier field",
            },
          ],
          initialValue,
        }}
        item={{
          label: "Issuing carrier",
          form,
        }}
        element={element}
      />
    </div>
  );
};

IssuingCarrierField.defaultProps = {
  isDisabled: false,
};

IssuingCarrierField.propTypes = {
  form: PropTypes.object,
  property: PropTypes.string,
  onChange: PropTypes.func,
  isRequired: PropTypes.bool,
  isDisabled: PropTypes.bool,
  bookingDetails: PropTypes.object,
};

export default IssuingCarrierField;
