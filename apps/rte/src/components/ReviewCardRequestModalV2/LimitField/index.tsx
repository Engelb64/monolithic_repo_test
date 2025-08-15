import { useCallback, useMemo } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";
import { parseInt } from "lodash";

import { Form, Input } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

import { CARD_REQUEST_STATUS } from "../../../utils/constants";
import { VALIDATION_ERRORS_VC } from "../../CardModals/IssueNewCardComponents/utils";
import { Field, FieldLabel, FieldValue } from "../styles";
import type { CardRequest } from "../types";

const { Field: FormField } = Form;

type LimitFieldProps = {
  cardRequest: CardRequest;
  form: WrappedFormUtils;
};

const LimitField = ({ cardRequest, form }: LimitFieldProps) => {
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
              message: VALIDATION_ERRORS_VC.EMPTY_CARD_LIMIT,
            },
            {
              validator: (rule, value, callback) => {
                const limitWithoutCommas = value.replace(/,/g, "");
                const limitAsNumber = parseInt(limitWithoutCommas);
                if (Number.isNaN(limitAsNumber)) {
                  callback();
                }

                if (limitAsNumber < 1 || limitAsNumber > 9999999 || limitAsNumber % 1 !== 0) {
                  callback(VALIDATION_ERRORS_VC.CARD_LIMIT_ERROR);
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

export default LimitField;
