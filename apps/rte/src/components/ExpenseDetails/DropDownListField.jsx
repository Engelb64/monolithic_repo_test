import { useContext, useEffect, useMemo, useRef } from "react";
import _get from "lodash/get";
import _isObject from "lodash/isObject";
import PropTypes from "prop-types";

import { useFlag } from "@core/feature-flags/clients";
import { Form } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { GET_EXPENSE_FIELD_VALUES } from "../../services/graphql/queries";
import DataSelector from "../DataSelector";
import ReadOnlyField from "./ReadOnlyField";

const DropDownListField = ({
  expense,
  field,
  elementProps,
  transformValue,
  revertValueTransformation,
}) => {
  const {
    referenceID,
    isRequired = false,
    name = "",
    optionKey,
    offset,
    property,
    readProperty,
    totalValuesSize,
    values: fieldValues,
    valueType,
    visibilityRuleIDs,
    isEnabled,
  } = field ?? {};

  const _values = transformValue ? fieldValues?.map(transformValue) : fieldValues;

  const releaseListItemDescription = useFlag("release-list-item-description");

  const values = valueType
    ? _values
    : _values?.map((value) => ({
        ...value,
        subText: releaseListItemDescription && value.description,
      }));

  const initialValue = useMemo(() => {
    const initValue = _get(expense, readProperty ?? property);

    const transformedValue = transformValue ? transformValue(initValue) : initValue;

    if (_isObject(transformedValue)) {
      return transformedValue[optionKey] ? transformedValue : null;
    }
    return transformedValue;
  }, [expense, readProperty, property, optionKey, transformValue]);

  const displayValue = initialValue?.name ?? initialValue;

  const { form, updateExpense, canEdit } = useContext(ExpenseDetailsContext);
  // we dont show error in split
  const { isASplit } = expense;

  const isFocusOnPopup = useRef(false);
  // useEffect for updating field when apply visibility rules
  // It solves issue with updating form after updated expense comes from cloud
  // in particular, when the visibility rule removes some list item, and the select in which it was selected is cleared
  useEffect(
    () => {
      if (initialValue !== form.getFieldValue(property)) {
        form.setFieldsValue({ [property]: initialValue });
      }
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialValue, property],
  );

  if (!canEdit || !isEnabled) {
    // https://centerid.atlassian.net/browse/CV3-21061
    // prevent render error in case if CC from expense doesn't exist, and null comes in instead
    const text = _isObject(displayValue) ? "Unassigned" : displayValue;
    return <ReadOnlyField {...{ expense, field, text }} />;
  }

  return (
    <Form.Field
      as={DataSelector}
      options={{
        id: property,
        initialValue,
        rules: [
          {
            required: isRequired,
            message: "Required field",
            transform: (v) => (typeof v === "string" ? v : v?.name),
          },
        ],
        onChange: (value) => {
          if ((initialValue?.[optionKey] ?? initialValue) === value) return;

          const valueForUpdate = revertValueTransformation
            ? revertValueTransformation(value)
            : value;

          updateExpense(field, expense.ID, {
            [property]: valueForUpdate || "",
          });
        },
      }}
      item={{
        label: name,
        text: displayValue,
        showError: !isASplit,
        form,
      }}
      element={{
        optionKey: optionKey ?? "name",
        optionValue: "name",
        size: "large",
        allowClear: !isRequired,
        scrollableAreaId: property,
        children: values,
        variables: {
          fieldID: referenceID ?? field.ID,
          ruleIDs: visibilityRuleIDs?.join(",") ?? null,
        },
        isNotCallEmptyQuery: true,
        placeholder: `Choose ${name.toLowerCase()}`,
        query: GET_EXPENSE_FIELD_VALUES,
        queryDataField: "expenseFieldValues",
        serverSearchKey: "contains",
        offset,
        totalValuesSize,
        loadMoreItemsOffset: 100,
        saveOnTabClick: true,
        highlightedFirstSearchedOption: true,
        saveOnBlur: true,
        onInputKeyDown: (e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && form.getFieldValue(property)) {
            form.setFieldsValue({
              [property]: null,
            });
          }
        },
        onMouseLeavePopup: () => {
          isFocusOnPopup.current = false;
        },
        onMouseEnterPopup: () => {
          isFocusOnPopup.current = true;
        },
        isFocusOnPopup,
        initialValue,
        getOptions: (response) => {
          const options = DataSelector.defaultProps.getOptions(response);

          return transformValue ? options?.map(transformValue) : options;
        },
        ...elementProps,
      }}
    />
  );
};

DropDownListField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
  elementProps: PropTypes.object,
  transformValue: PropTypes.func,
  revertValueTransformation: PropTypes.func,
};

export default DropDownListField;
