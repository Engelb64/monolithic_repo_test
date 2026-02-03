import { useMemo } from "react";
import { get, isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Form, Heading, KPI } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { styleConstructor } from "@core/ui-legacy/utils";

import useFieldRuleConstructor from "../../common/useFieldRuleConstructor";
import { sortData } from "../../utils";
import {
  getSelectableActionList,
  getSelectedItemByProps,
  getSelectedItemByValue,
} from "../../utils/defaultFormFieldRule";
import DataSelector from "../DataSelector";
import ConditionBuilder from "../Rules/ConditionBuilder";

const { Field } = Form;

const containerId = "form-field-rule";

const RuleDescription = styled.div`
  padding: 1rem 0;
  margin-bottom: 2rem;
  color: ${Colors.monumental};
  border-top: 1px solid ${Colors.lunar_gray};
  border-bottom: 1px solid ${Colors.lunar_gray};
`;

const ActionsWrapper = styled.div`
  padding-bottom: 1.5rem;
  text-align: right;

  button:not(:last-child) {
    margin-right: 0.5rem;
  }
`;

const ActionElementWrapper = styled.div`
  display: flex;
  margin-top: 1rem;
  margin-left: 3.275rem;
  ${media.lessThan("medium")`
    display: block;
  `};
  ${({ styling = {} }) => styleConstructor(styling)};
`;

const FormFieldRuleForm = ({
  form,
  currencyCode,
  fieldName,
  property,
  expenseFields,
  context,
  onSave,
  ruleData,
  actionButtons,
}) => {
  const metaData = useMemo(
    () => ({
      fields: expenseFields,
      context,
      currencyCode,
    }),
    [currencyCode, context, expenseFields],
  );

  const rule = useMemo(() => ruleData || new Object({}), [ruleData]);

  const {
    constructedRule,
    conditions,
    actions,
    logicalOperator,
    onUpsertCondition,
    onRemoveCondition,
    onSetActions,
    onSetLogicalOperator,
  } = useFieldRuleConstructor(rule, metaData, fieldName);
  const { description } = constructedRule;

  const updateRuleActions = (value) => {
    const defaultSelectedOption = getSelectedItemByValue(value);
    onSetActions([
      {
        field: "isVisible",
        ...defaultSelectedOption.properties.isVisible,
      },
      {
        field: "isRequired",
        ...defaultSelectedOption.properties.isRequired,
      },
    ]);
  };

  const policyFields = useMemo(
    () =>
      expenseFields
        .filter((item) => item.property !== property)
        .map((item) => ({
          ...item,
          defaultValue: item.defaultValue,
          // item.property === 'receipt' ? true : item.defaultValue,
          defaultValueLabel: null,
          // item.property === 'receipt' ? 'attached' : null,
        })),
    [expenseFields, property],
  );

  let selectedAction;

  if (actions.length) {
    selectedAction = getSelectedItemByProps(
      actions.find((item) => item.field === "isVisible").value,
      actions.find((item) => item.field === "isRequired").value,
    );
  } else {
    updateRuleActions("visibleAndRequired");
  }

  const saveRule = () => {
    const {
      evaluation: { conditions: evaluationConditions, actions: evaluationActions, if: ifCondition },
    } = constructedRule;
    const newRule = {
      actions: evaluationActions,
      conditions: evaluationConditions.map(({ isExclusion, ...rest }) => ({
        ...rest,
        value: Array.isArray(rest.value) ? JSON.stringify(rest.value) : rest.value,
      })),
      if: ifCondition,
    };
    onSave(newRule);
  };

  const handleSave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    form.validateFields({ force: true }, (err) => {
      if (!err) {
        saveRule();
      }
    });
  };

  const actionList = useMemo(() => getSelectableActionList(property), [property]);

  const handleFilterPropertyOptions = (options, field) => {
    const usedOptions = new Set(conditions.map((i) => i.field));

    return options.filter(
      (o) =>
        !o.isDeleted &&
        (o.property === field || !usedOptions.has(o.property) || o.property === "amount"),
    );
  };

  const handleSortValueOptions = sortData;

  const validateCondition = (_, val, callback, condition, conditionProperty) => {
    if (
      conditionProperty === "value" &&
      ((val !== 0 && !val) || (Array.isArray(val) && isEmpty(val)))
    ) {
      const fieldLabel = get(condition, "fieldLabel", "field");
      callback(`${fieldLabel} value is required.`);
    }
    callback();
  };

  const renderDescription = () =>
    description ? (
      <RuleDescription>
        <KPI.Label
          label="Rule description"
          styling={{
            fontSize: "0.75rem",
          }}
        />
        {description}
      </RuleDescription>
    ) : (
      <RuleDescription>Rule description</RuleDescription>
    );

  const renderDropdownField = (options, element, placeholder) => (
    <Field
      as={DataSelector}
      options={options}
      item={{ form }}
      element={{
        allowClear: false,
        size: "large",
        placeholder: placeholder ? `${placeholder} selection …` : undefined,
        ...element,
        parentId: containerId,
      }}
    />
  );

  const renderActionList = () => {
    const options = {
      id: "action-list",
      initialValue: selectedAction,
      onChange: (value) => {
        if (value) {
          updateRuleActions(value.key);
        }
      },
    };
    const element = {
      "data-testid": "rule-action-dropdown",
      labelInValue: true,
      optionValue: "label",
      optionKey: "key",
      children: actionList,
      "aria-labelledby": "rule-then-make-field-text",
    };
    return (
      <ActionElementWrapper
        styling={{
          display: "inline-block",
          maxWidth: "20rem",
          minWidth: "11rem",
          margin: "0 0.75rem",
        }}
      >
        {renderDropdownField(options, element, null)}
      </ActionElementWrapper>
    );
  };

  const renderRuleAction = () => (
    <Heading as="h5" id="rule-then-make-field-label">
      <span id="rule-then-make-field-text">{`Then make ${fieldName.toLowerCase()} field`}</span>{" "}
      {renderActionList()}
    </Heading>
  );

  const conditionProps = {
    containerId,
    currencyCode,
    form,
    policyFields,
    defaultValueLabel: "…",
    items: conditions,
    canRemove: conditions.length > 1,
    onUpsert: onUpsertCondition,
    onRemove: onRemoveCondition,
    logicalOperator,
    omitOperators: [],
    onChangeLogicalOperator: onSetLogicalOperator,
    canChangeLogicalOperator: true,
    onValidateCondition: validateCondition,
    onFilterPropertyOptions: handleFilterPropertyOptions,
    onSortValueOptions: handleSortValueOptions,
  };

  return (
    <Form id={containerId} onSubmit={handleSave} hideRequiredMark>
      <ConditionBuilder {...conditionProps} />
      {renderRuleAction()}
      {renderDescription()}
      <ActionsWrapper>{actionButtons}</ActionsWrapper>
    </Form>
  );
};

FormFieldRuleForm.propTypes = {
  form: PropTypes.object,
  currencyCode: PropTypes.string,
  fieldName: PropTypes.string,
  property: PropTypes.string,
  expenseFields: PropTypes.array,
  context: PropTypes.object,
  ruleData: PropTypes.object,
  onSave: PropTypes.func,
  actionButtons: PropTypes.array,
};

export default FormFieldRuleForm;
