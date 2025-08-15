import { memo, useMemo } from "react";
import { isEmpty, isEqual } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Button, FooterToolbar, Form } from "@core/ui-legacy";

import DataSelector from "../../DataSelector";

const media = generateMedia({
  medium: "62.75rem",
});

const FooterToolbarStyled = styled(FooterToolbar)`
  ${media.greaterThan("medium")`
    padding-left: 18rem;
  `};
`;

const FieldWrapper = styled.div`
  margin-top: 1.5rem;
  max-width: 18.75rem;
  width: 100%;
`;

const DataSelectorStyled = styled(DataSelector)`
  max-width: 18.75rem !important;
  width: 100% !important;
  text-transform: capitalize !important;
`;

const containerId = "expense-fields-mapping-configuration-form";

const transformValues = (formValues) => {
  const transformedValues = { ...formValues };
  // transform default value
  if (!isEmpty(formValues.defaultValue)) {
    transformedValues.defaultValue = {
      ID: formValues.defaultValue.key,
      name: formValues.defaultValue.label,
    };
  }
  return transformedValues;
};

const MappingConfigurationForm = ({
  expenseField,
  loading,
  mappingRule,
  form,
  onCancel,
  onSubmit,
}) => {
  const { name } = expenseField || {};

  const defaultValue = useMemo(
    () =>
      isEmpty(mappingRule?.defaultValue)
        ? mappingRule.defaultValue
        : {
            key: mappingRule.defaultValue.ID,
            label: mappingRule.defaultValue.name,
          },
    [mappingRule],
  );

  const handleCancel = () => {
    form.validateFields((error, values) => onCancel(values, error));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((error, values) => {
      if (error) return;
      onSubmit(transformValues(values));
    });
  };

  const getActions = () => [
    <Button
      id="mapping-configuration-cancel-btn"
      data-testid="mapping-configuration-cancel-btn"
      key="mapping-configuration-cancel-btn"
      type="cancel"
      size="large"
      onClick={handleCancel}
    >
      Cancel
    </Button>,
    <Button
      id="mapping-configuration-save-btn"
      data-testid="mapping-configuration-save-btn"
      key="mapping-configuration-save-btn"
      type="primary"
      size="large"
      htmlType="submit"
      loading={loading}
    >
      Save
    </Button>,
  ];

  return (
    <Form id={containerId} onSubmit={handleSubmit}>
      <FieldWrapper>
        <Form.Field
          as={DataSelectorStyled}
          options={{
            id: "defaultValue",
            initialValue: defaultValue,
          }}
          item={{
            label: `Default ${name}`,
            form,
          }}
          element={{
            "data-testid": "defaultValue",
            size: "large",
            notFoundContent: "No field types found",
            allowClear: true,
            labelInValue: true,
            placeholder: `Set default ${name}`,
            parentId: containerId,
            ...expenseField?.valuesQuery,
            optionKey: "ID",
            fetchPolicy: "network-only",
          }}
        />
      </FieldWrapper>
      <FooterToolbarStyled>{getActions()}</FooterToolbarStyled>
    </Form>
  );
};

MappingConfigurationForm.propTypes = {
  form: PropTypes.object.isRequired,
  expenseField: PropTypes.shape({
    ID: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    property: PropTypes.string.isRequired,
    defaultValue: PropTypes.string,
    valuesQuery: PropTypes.shape({
      optionKey: PropTypes.string,
      optionValue: PropTypes.string,
      queryDataField: PropTypes.string,
      query: PropTypes.any,
      variables: PropTypes.any,
      serverSearchKey: PropTypes.string,
    }),
    mappingRuleID: PropTypes.string,
    useMultiSetMap: PropTypes.bool,
  }),
  mappingRule: PropTypes.shape({
    defaultValue: PropTypes.shape({
      ID: PropTypes.string,
      name: PropTypes.string,
    }),
  }).isRequired,
  loading: PropTypes.bool,
  onSubmit: PropTypes.func,
  onCancel: PropTypes.func,
};

export default memo(
  Form.create({
    name: "mapping-rule-default-value-form",
    onValuesChange: ({ mappingRule, onChange }, changedValues) => {
      const newValues = transformValues(changedValues);
      const changedFields = {
        defaultValue: !isEqual(mappingRule.defaultValue, newValues.defaultValue),
      };
      onChange(newValues, changedFields);
    },
  })(MappingConfigurationForm),
);
