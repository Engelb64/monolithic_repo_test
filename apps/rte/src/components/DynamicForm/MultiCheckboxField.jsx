import { useContext, useMemo, useState } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Checkbox, Form } from "@core/ui-legacy";

import DynamicFormContext from "../../common/DynamicFormContext";
import ReadOnlyField from "../ReadOnlyField";

const CheckboxGroup = styled(Checkbox.Group)`
  display: flex;
  flex-direction: column;

  & > .ant-checkbox-group-item {
    margin: 8px 0;
  }
`;

const ReadOnlyMultiCheckboxField = ({ options, value }) => {
  const array = useMemo(
    () =>
      options.map(({ ID, name }) => ({
        label: name,
        text: value.includes(ID) ? "Yes" : "No",
      })),
    [options, value],
  );

  return (
    <div>
      {array.map(({ text, label }) => (
        <ReadOnlyField {...{ text, label }} />
      ))}
    </div>
  );
};

const MultiCheckbox = ({ onChange, values, value }) => {
  const [checkedList, setCheckedList] = useState(() =>
    value.map((v) => values.find(({ ID }) => ID === v).name),
  );
  const options = useMemo(() => values.map(({ name }) => name), [values]);

  const handleOnChange = (checkedValues) => {
    const checkedIDs = checkedValues.map((v) => values.find(({ name }) => name === v).ID);

    setCheckedList(checkedValues);
    onChange(checkedIDs);
  };

  return (
    <CheckboxGroup
      {...{
        options,
        value: checkedList,
        onChange: handleOnChange,
      }}
    />
  );
};

const MultiCheckboxField = ({ entity, field }) => {
  const { form, canEdit } = useContext(DynamicFormContext);

  const { defaultValue, property, values } = field;

  const initialValue = _get(entity, property, defaultValue ?? []);

  if (!canEdit) {
    return (
      <ReadOnlyMultiCheckboxField
        {...{
          options: values,
          value: initialValue,
        }}
      />
    );
  }

  return (
    <Form.Field
      {...{
        as: MultiCheckbox,
        options: {
          id: property,
          initialValue,
        },
        item: {
          form,
        },
        element: {
          values,
        },
      }}
    />
  );
};

MultiCheckbox.propTypes = {
  values: PropTypes.arrayOf(PropTypes.shape({ ID: PropTypes.string, name: PropTypes.string })),
  onChange: PropTypes.func,
  value: PropTypes.arrayOf(PropTypes.string),
};

ReadOnlyMultiCheckboxField.propTypes = {
  options: PropTypes.arrayOf(PropTypes.shape({ ID: PropTypes.string, name: PropTypes.string })),
  value: PropTypes.arrayOf(PropTypes.string),
};

MultiCheckboxField.propTypes = {
  form: PropTypes.object,
  entity: PropTypes.object,
  field: PropTypes.object,
  canEdit: PropTypes.bool,
};

export default MultiCheckboxField;
