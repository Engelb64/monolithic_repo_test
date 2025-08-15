import { memo, useMemo } from "react";
import { debounce, get, isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, InputCurrencyNumber } from "@core/ui-legacy";
import { convertToDollars, convertToPennies } from "@core/ui-legacy/utils";

const FieldWrapper = styled.div`
  max-width: 250px;
  width: 100%;
`;

const PRECISION = 5;

const ReimbursableRateEditForm = ({ form, field, disabled }) => {
  const initialValue = useMemo(
    () => convertToDollars(+get(field, "defaultValue", 0), PRECISION),
    [field],
  );

  return (
    <Form>
      <FieldWrapper>
        <Form.Field
          as={InputCurrencyNumber}
          options={{
            id: "reimbursementRate",
            rules: [
              {
                required: true,
                message: "Please input Reimbursement Rate.",
              },
              {
                pattern: /^(?=.+)(?:[1-9]\d*|0)?(?:\.\d+)?$/,
                transform: (value) => +value,
                validator: (rule, value) => value > 0,
                message: "Should be a positive number.",
              },
            ],
            initialValue,
          }}
          item={{
            label: "Reimbursement Rate",
            form,
          }}
          element={{
            size: "large",
            autoFocus: false,
            precision: null,
            disabled,
          }}
        />
      </FieldWrapper>
    </Form>
  );
};

ReimbursableRateEditForm.propTypes = {
  form: PropTypes.object.isRequired,
  field: PropTypes.object.isRequired,
  // eslint-disable-next-line react/no-unused-prop-types
  onChangeValue: PropTypes.func,
  disabled: PropTypes.bool,
};

export default memo(
  Form.create({
    onFieldsChange: debounce(({ field, onChangeValue }, { reimbursementRate }) => {
      if (reimbursementRate) {
        const { validating, errors, value } = reimbursementRate;
        if (!validating && isEmpty(errors)) {
          const initialValue = +get(field, "defaultValue", 0);
          const newValue = convertToPennies(value, PRECISION);
          if (newValue !== initialValue) {
            onChangeValue(field.ID, {
              defaultValue: newValue,
            });
          }
        }
      }
    }, 300),
  })(ReimbursableRateEditForm),
);
