import { useMemo, useState } from "react";
import { isArray, isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import DataSelector from "../../DataSelector";

const DataSelectorStyled = styled(DataSelector)`
  max-width: 18.75rem !important;
  width: 100% !important;
  text-transform: capitalize !important;
`;

const LabelStyled = styled.div`
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  word-wrap: "break-word";
  word-break: "break-word";
  text-transform: capitalize !important;
`;

const PlaceholderStyled = styled.span`
  color: ${Colors.placeholder_gray};
  font-weight: 100;
`;

const EditableRuleSet = ({ id, label, value, onChange, defaultEditMode, ...restProps }) => {
  const [isEditMode, setEditMode] = useState(defaultEditMode);

  const placeholder = `Select ${label}`;

  const setValue = useMemo(
    () =>
      isEmpty(value)
        ? null
        : {
            key: value.ID,
            label: value.name,
          },
    [value],
  );

  const renderedLabel = useMemo(() => {
    if (!isEmpty(value)) {
      return isArray(value) ? value.map(({ name }) => name).join(", ") : (value?.name ?? label);
    }
    return <PlaceholderStyled>{placeholder}</PlaceholderStyled>;
  }, [label, placeholder, value]);

  if (isEditMode) {
    return (
      <DataSelectorStyled
        key={id}
        id={id}
        data-id={`data-id:${id}`}
        onChange={(selected) => {
          onChange(selected);
          setEditMode(false);
        }}
        placeholder={placeholder}
        showSearch
        labelInValue
        value={setValue}
        defaultOpen
        autoFocus
        onBlur={() => setEditMode(false)}
        {...restProps}
        optionKey="ID"
      />
    );
  }

  return <LabelStyled onClick={() => setEditMode(true)}>{renderedLabel}</LabelStyled>;
};

EditableRuleSet.propTypes = {
  id: PropTypes.string,
  label: PropTypes.string,
  value: PropTypes.any,
  defaultEditMode: PropTypes.bool,
  onChange: PropTypes.func,
};

EditableRuleSet.defaultProps = {
  defaultEditMode: false,
};

export default EditableRuleSet;
