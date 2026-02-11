import { useContext, useEffect, useMemo, useRef } from "react";
import _get from "lodash/get";
import _isObject from "lodash/isObject";
import PropTypes from "prop-types";

import { useFlag } from "@core/feature-flags/clients";
import { RoleCode } from "@core/access-checker";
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

  const { form, updateExpense, canEdit, prioritizeRole } =
    useContext(ExpenseDetailsContext) ?? {};

  const initialValue = useMemo(() => {
    const initValue = _get(expense, readProperty ?? property);

    const transformedValue = transformValue ? transformValue(initValue) : initValue;

    if (_isObject(transformedValue)) {
      return transformedValue[optionKey] ? transformedValue : null;
    }
    return transformedValue;
  }, [expense, readProperty, property, optionKey, transformValue]);

  const displayValue = initialValue?.name ?? initialValue;

  const { isASplit, ID: expenseID } = expense;

  const fieldID = useMemo(() => {
    return `${expenseID}_${property}`;
  }, [expenseID, property]);

  const labelID = useMemo(() => {
    return `${fieldID}__label`;
  }, [fieldID]);

  const isFocusOnPopup = useRef(false);
  useEffect(
    () => {
      if (initialValue !== form.getFieldValue(fieldID)) {
        form.setFieldsValue({ [fieldID]: initialValue });
      }
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialValue, fieldID],
  );

  if (!canEdit || !isEnabled) {
    const text = _isObject(displayValue) ? "Unassigned" : displayValue;
    return <ReadOnlyField {...{ expense, field, text }} />;
  }

  return (
    <Form.Field
      as={DataSelector}
      options={{
        id: fieldID,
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
        label: <span id={labelID}>{name}</span>,
        text: displayValue,
        showError: !isASplit,
        form,
      }}
      element={{
        optionKey: optionKey ?? "name",
        optionValue: "name",
        size: "large",
        allowClear: !isRequired,
        scrollableAreaId: fieldID,
        children: values,
        variables: {
          fieldID: referenceID ?? field.ID,
          showHidden: prioritizeRole === RoleCode.FM,
          ruleIDs:
            prioritizeRole === RoleCode.FM ? null : visibilityRuleIDs?.join(",") ?? null,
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
        "aria-labelledby": labelID,
        onInputKeyDown: (e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && form.getFieldValue(fieldID)) {
            form.setFieldsValue({
              [fieldID]: null,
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
