import { useCallback, useMemo } from "react";
import { parseInt } from "lodash";
import PropTypes from "prop-types";

import { Form, Input } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

import { CARD_REQUEST_STATUS } from "../../../utils/constants";
import { Field, FieldLabel, FieldValue } from "../styles";

const { Field: FormField } = Form;

const LimitField = ({ cardRequest, form }) => {
  const editFormatter = useMemo(() => new Intl.NumberFormat("en-US"), []);
  const readFormatter = useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }),
    [],
  );

  const handleLimitChange = useCallback(
    (e) => {
      const limitWithoutCommas = e.target.value.replace(/,/g, "");
      const limitAsNumber = parseInt(limitWithoutCommas);

      if (Number.isNaN(limitAsNumber)) {
        e.target.value = "";
        return;
      }

      e.target.value = editFormatter.format(limitAsNumber);
    },
    [editFormatter],
  );

  if (cardRequest.status !== CARD_REQUEST_STATUS.IN_REVIEW) {
    return (
      <Field>
        <FieldLabel>Limit</FieldLabel>
        <FieldValue>{readFormatter.format(convertToDollars(cardRequest.limit))}</FieldValue>
      </Field>
    );
  }

  return (
    <FormField
      {...{
        as: Input,
        options: {
          id: "limit",
          initialValue: editFormatter.format(convertToDollars(cardRequest.limit)),
          rules: [
            {
              required: true,
              message: "Limit is a required field",
            },
            {
              validator: (rule, value, callback) => {
                const limitWithoutCommas = value.replace(/,/g, "");
                const limitAsNumber = parseInt(limitWithoutCommas);
                if (Number.isNaN(limitAsNumber)) {
                  callback();
                }

                if (limitAsNumber < 1 || limitAsNumber > 9999999 || limitAsNumber % 1 !== 0) {
                  callback(
                    "Card limit cannot exceed $9,999,999, be less than $1, or contain decimals",
                  );
                } else {
                  callback();
                }
              },
            },
          ],
        },
        element: {
          suffix: "$",
          onChange: handleLimitChange,
        },
        item: {
          label: "Limit",
          form,
        },
      }}
    />
  );
};

LimitField.propTypes = {
  cardRequest: PropTypes.object,
  form: PropTypes.object,
};

export default LimitField;
