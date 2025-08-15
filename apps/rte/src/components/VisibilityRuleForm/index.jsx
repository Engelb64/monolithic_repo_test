import { useMemo } from "react";
import { get, isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { DescriptionFormat } from "@core/rule-builder";
import { Form, Heading, KPI } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useFieldRuleConstructor from "../../common/useFieldRuleConstructor";
import { sortData } from "../../utils";
import ConditionBuilder from "../Rules/ConditionBuilder";

const containerId = "form-field-rule";

const RuleDescription = styled.div`
  padding: 1rem 0;
  margin-bottom: 2rem;
  color: ${Colors.monumental};
  border-top: 1px solid ${Colors.lunar_gray};
  border-bottom: 1px solid ${Colors.lunar_gray};
`;

const HeadingStyled = styled(Heading)`
  margin-bottom: 2.5rem;
`;

const ActionsWrapper = styled.div`
  padding-bottom: 1.5rem;
  text-align: right;

  button:not(:last-child) {
    margin-right: 0.5rem;
  }
`;

const VisibilityRuleForm = ({
  form,
  currencyCode,
  fieldName,
  listItems,
  listEntities,
  onSave,
  ruleData,
  actionButtons,
  isExpenseType,
}) => {
  const { expenseFields, ...context } = listEntities;
  const metaData = useMemo(
    () => ({
      fields: expenseFields,
      context,
      currencyCode,
    }),
    [currencyCode, context, expenseFields],
  );

  const rule = useMemo(() => ruleData || new Object({}), [ruleData]);

  const ruleTarget = useMemo(() => {
    if (listItems.length === 1) {
      return listItems[0].name;
    }
    return `selected ${isExpenseType ? "expense types" : "items"}`;
  }, [listItems, isExpenseType]);
  const {
    constructedRule,
    conditions,
    logicalOperator,
    actions,
    onSetActions,
    onUpsertCondition,
    onRemoveCondition,
    onSetLogicalOperator,
  } = useFieldRuleConstructor(rule, metaData, ruleTarget, DescriptionFormat.ActionBeforeCondition);
  const { description } = constructedRule;

  if (!actions.length) {
    onSetActions([
      {
        valueLabel: "visible",
      },
    ]);
  }

  const saveRule = () => {
    const newRule = {
      conditions: constructedRule.evaluation.conditions.map(({ isExclusion, ...rest }) => ({
        ...rest,
        value: Array.isArray(rest.value) ? JSON.stringify(rest.value) : rest.value,
      })),
      if: constructedRule.evaluation.if,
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

  const renderRuleAction = () => (
    <HeadingStyled as="h5">
      {`Then make the ${ruleTarget} visible in the ${fieldName} menu`}.
    </HeadingStyled>
  );

  const conditionProps = {
    containerId,
    currencyCode,
    form,
    policyFields: expenseFields,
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

VisibilityRuleForm.propTypes = {
  form: PropTypes.object,
  currencyCode: PropTypes.string,
  fieldName: PropTypes.string,
  listItems: PropTypes.arrayOf(
    PropTypes.shape({
      ID: PropTypes.string,
      name: PropTypes.string,
    }),
  ),
  listEntities: PropTypes.shape({
    costCenters: PropTypes.arrayOf(
      PropTypes.shape({
        ID: PropTypes.string,
        name: PropTypes.string,
      }),
    ),
    expenseTypes: PropTypes.arrayOf(
      PropTypes.shape({
        ID: PropTypes.string,
        name: PropTypes.string,
      }),
    ),
    users: PropTypes.shape({
      items: PropTypes.arrayOf(
        PropTypes.shape({
          ID: PropTypes.string,
          fullName: PropTypes.string,
        }),
      ),
    }),
    expenseFields: PropTypes.arrayOf(
      PropTypes.shape({
        ID: PropTypes.string,
        property: PropTypes.string,
        name: PropTypes.string,
        uiType: PropTypes.string,
        values: PropTypes.arrayOf(
          PropTypes.shape({
            ID: PropTypes.string,
            name: PropTypes.string,
          }),
        ),
      }),
    ),
  }),
  ruleData: PropTypes.object,
  onSave: PropTypes.func,
  actionButtons: PropTypes.array,
  isExpenseType: PropTypes.bool,
};

export default VisibilityRuleForm;
