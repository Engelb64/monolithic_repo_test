import { useEffect, useMemo, useState } from "react";
import { isArray, isEqual, isNull, isUndefined } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../DataSelector";

const DataSelectorStyled = styled(DataSelector)`
  max-width: 18.75rem !important;
  width: 90% !important;
  text-transform: capitalize !important;
`;

const LabelStyled = styled.div`
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  word-wrap: break-word;
  word-break: break-word;
  white-space: break-spaces;
`;

const PlaceholderStyled = styled.span`
  color: ${Colors.monumental};
  font-weight: 100;
  font-style: italic;
`;

const EditableRuleCondition = ({
  id,
  label,
  value: initialValue,
  onChange,
  defaultEditMode,
  defaultOpen,
  expenseField,
  onBlur,
  ...restProps
}) => {
  const [isEditMode, setEditMode] = useState(defaultEditMode);
  const [isOpen, setIsOpen] = useState(false);

  const placeholder = `Select ${label}`;

  const conditionInitialValues = useMemo(
    () =>
      isArray(initialValue)
        ? initialValue.map(({ ID, name }) => ({
            key: ID,
            label: name,
          }))
        : initialValue,
    [initialValue],
  );

  const [value, setValue] = useState(conditionInitialValues);

  const handleChange = (newValue) => {
    if (newValue.some(({ key }) => isNull(key))) {
      setValue(null);
      submitChanges(null);
    } else if (newValue.some(({ key }) => isUndefined(key))) {
      setValue(undefined);
      submitChanges(undefined);
    } else if (newValue.length) {
      setValue(newValue);
    } else {
      setValue(undefined);
    }
  };

  useEffect(
    () => {
      if (!isEqual(value, conditionInitialValues)) {
        setValue(conditionInitialValues);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conditionInitialValues],
  );

  const submitChanges = useMemo(
    () => (newValue) => {
      if (isArray(newValue) && !newValue.length) {
        newValue = undefined;
      }
      if (!isEqual(newValue, conditionInitialValues)) {
        onChange(newValue);
      }
      setEditMode(false);
      onBlur();
    },
    [conditionInitialValues, onChange, onBlur],
  );

  const renderedLabel = useMemo(() => {
    if (isArray(initialValue) && initialValue.length) {
      return initialValue.map(({ name }) => name).join(", ");
    }
    if (isNull(initialValue)) {
      return <PlaceholderStyled>Blank</PlaceholderStyled>;
    }
    return <PlaceholderStyled>Any value</PlaceholderStyled>;
  }, [initialValue]);

  if (isEditMode) {
    return (
      <DataSelectorStyled
        key={id}
        id={id}
        data-id={`data-id:${id}`}
        mode="multiple"
        onChange={handleChange}
        placeholder={placeholder}
        showSearch
        labelInValue
        defaultOpen={defaultOpen || isOpen}
        autoFocus
        value={value}
        onBlur={submitChanges}
        actionOptions={[
          {
            label: "Blank",
            value: null,
          },
          {
            label: "Any Value",
            value: undefined,
          },
        ]}
        {...expenseField?.valuesQuery}
        optionKey="ID"
        {...restProps}
      />
    );
  }

  return (
    <LabelStyled
      onClick={() => {
        setEditMode(true);
        setIsOpen(true);
      }}
    >
      {renderedLabel}
    </LabelStyled>
  );
};

EditableRuleCondition.propTypes = {
  id: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  value: PropTypes.any,
  expenseField: PropTypes.object.isRequired,
  defaultEditMode: PropTypes.bool,
  defaultOpen: PropTypes.bool,
  onChange: PropTypes.func,
  onBlur: PropTypes.func,
};

EditableRuleCondition.defaultProps = {
  defaultEditMode: false,
  defaultOpen: true,
  onBlur: () => null,
};

export default EditableRuleCondition;
