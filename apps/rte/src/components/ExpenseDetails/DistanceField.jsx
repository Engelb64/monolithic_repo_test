import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Form, InputDistanceNumber } from "@core/ui-legacy";
import { formatNumber } from "@core/ui-legacy/utils";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { convertToHundredth } from "../../utils/expense";
import ReadOnlyField from "./ReadOnlyField";

const { Field } = Form;

const InputDistanceNumberStyled = styled(InputDistanceNumber)`
  width: 9.375rem !important;
`;

const DistanceField = ({ expense, field }) => {
  const { mileage } = expense;
  const { defaultValue, isRequired, name, property, isEnabled } = field;
  const { form, canEdit, updateExpense } = useContext(ExpenseDetailsContext);

  const distance = _get(expense, property, defaultValue ?? 0);
  const initialValue = useMemo(() => distance / 100 || 0, [distance]);
  const [newDistance, setNewDistance] = useState(initialValue);

  useEffect(
    () => {
      if (initialValue !== form.getFieldValue(property)) {
        form.setFieldsValue({ [property]: initialValue });
      }
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialValue, property],
  );

  const saveChanges = useCallback(() => {
    if (form.isFieldTouched(property) && newDistance !== initialValue) {
      updateExpense(field, expense.ID, {
        [property]: convertToHundredth(newDistance),
      });
    }
  }, [expense.ID, field, form, initialValue, newDistance, property, updateExpense]);

  if (!canEdit || !isEnabled) {
    const formattedDistance = formatNumber({
      value: distance / 100,
      suffix: mileage?.units,
    });

    return <ReadOnlyField expense={expense} field={field} text={formattedDistance} />;
  }

  return (
    <Field
      as={InputDistanceNumberStyled}
      options={{
        id: property,
        initialValue,
        rules: [
          {
            required: isRequired,
            message: "Required field",
          },
        ],
        onChange: (value) => {
          setNewDistance(value || 0);
        },
      }}
      item={{
        label: name,
        form,
      }}
      element={{
        size: "large",
        precision: 2,
        formatNumberParams: {
          distanceUnits: mileage?.units,
          precision: 2,
        },
        placeholder: "Add Miles",
        max: 100000, // TODO: receive this limit from the policy
        min: 0, // disallow negative distance
        onBlur: saveChanges,
        onPressEnter: (e) => {
          e.preventDefault();
          saveChanges();
        },
      }}
    />
  );
};

DistanceField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default DistanceField;
