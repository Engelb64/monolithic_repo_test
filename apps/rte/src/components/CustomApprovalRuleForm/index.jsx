import { useMemo } from "react";
import gql from "graphql-tag";
import { get, isArray, isEmpty } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { ApprovalRuleType as RuleType } from "@core/rule-builder";
import { Form, KPI, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useRuleConstructor from "../../common/useRuleConstructor";
import { GET_USERS_FOR_DROPDOWN } from "../../services/graphql/queries";
import { sortData } from "../../utils";
import { DEFAULT_OPTION_KYE } from "../../utils/constants";
import ActionBuilder from "../Rules/ActionBuilder";
import ConditionBuilder from "../Rules/ConditionBuilder";
import skeletonProps from "./skeleton";

const containerId = "custom-approval-rule-form";

const actionList = [
  {
    key: RuleType.Custom,
    label: "require approval from the following",
  },
  {
    key: RuleType.AutoApprove,
    label: "automatically approve the expense",
  },
];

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

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

export const DEFAULT_APPROVER_RULE_KEY = "DEFAULT_APPROVER";

const CustomApprovalRuleForm = ({
  form,
  data,
  loading,
  onSave,
  currencyCode,
  ruleData,
  getActions,
}) => {
  // memoize rule and meta-data so values don't change in useRuleConstructor
  const policyFields = useMemo(() => {
    const fields = get(data, "policyFields", {});
    return fields.map((field) => ({
      ...field,
      defaultValue: field.defaultValue,
      defaultValueLabel: null,
    }));
  }, [data]);

  const metaData = useMemo(
    () => ({
      // Pre-process actions before sending to generateRule(); (refactor candidate)
      transformActions: (actions) => {
        if (actions.length === 0) return actions;
        const values = actions.map((a) => ({
          ...a,
          valueType: "approver", // TODO Update enum on default approver story
        }));
        return [{ field: "approvers", fieldLabel: "Approvers", values }];
      },
      omitProperties: ["isDeleted"],
      fields: policyFields,
      context: data.context,
      currencyCode,
    }),
    [currencyCode, data, policyFields],
  );

  const rule = useMemo(() => ruleData || { type: RuleType.Custom }, [ruleData]);

  const {
    constructedRule,
    conditions,
    actions,
    logicalOperator,
    onSetRuleType,
    onUpsertCondition,
    onRemoveCondition,
    onUpsertAction,
    onRemoveAction,
    onSetLogicalOperator,
  } = useRuleConstructor(rule, metaData);
  const { description, type: actionType } = constructedRule;

  const handleSave = (e) => {
    e.preventDefault();
    form.validateFields({ force: true }, (err) => {
      if (!err) {
        onSave(constructedRule);
      }
    });
  };

  const handleFilterPropertyOptions = (options, field) => {
    const usedOptions = new Set(conditions.map((i) => i.field));

    return options.filter(
      (o) =>
        !o.isDeleted && (o.field === field || !usedOptions.has(o.field) || o.field === "amount"),
    );
  };

  const handleGetUsersOptions = (usersData) => {
    const options = usersData.items;
    if (!options) return options;
    // add default approver to top of list
    if (options[0].ID !== DEFAULT_APPROVER_RULE_KEY) {
      options.splice(0, 0, {
        fullName: "Default approver",
        ID: DEFAULT_APPROVER_RULE_KEY,
        sticky: true,
      });
    }

    return options;
  };

  const handleSortValueOptions = sortData;

  const validateCondition = (_, val, callback, condition, property) => {
    if (property === "value" && val !== 0 && (!val || (isArray(val) && isEmpty(val)))) {
      const fieldLabel = get(condition, "fieldLabel", "field");
      callback(`${fieldLabel} value is required.`);
    }
    callback();
  };

  const validateAction = async (actRule, val, callback, action, property) => {
    if (property === "action") {
      const fieldLabel = get(action, "fieldLabel", "field");
      if (val) {
        let useCount = 1;
        actions
          .filter((act) => !actRule.field.startsWith(act.ID))
          .forEach((a) => {
            if (a.value === val) {
              useCount += 1;
            }
          });

        if (useCount > 1) {
          callback(`${fieldLabel} value must be unique.`);
        }
        if (
          actions.length === 1 &&
          (val === DEFAULT_APPROVER_RULE_KEY ||
            val[DEFAULT_OPTION_KYE] === DEFAULT_APPROVER_RULE_KEY) &&
          action.value === DEFAULT_APPROVER_RULE_KEY
        ) {
          callback(`Default approver require at least one additional approver.`);
        }
      } else {
        callback(`${fieldLabel} value is required.`);
      }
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

  const actionPropsFromType = useMemo(() => {
    const mapPropsToActionType = {
      [RuleType.Custom]: {
        canRemove: actions.length > 1,
        shouldInitAction: actions.length === 0,
        actionParams: {
          valuesQuery: {
            query: GET_USERS_FOR_DROPDOWN,
            queryDataField: "simpleUsers",
            optionValue: "fullName",
            serverSearchKey: "prefix",
            variables: { limit: 25, archived: false, usertype: "employee" },
          },
          field: "approvers",
          fieldLabel: "Approver",
          actionLabel: "approver",
          // TODO Remove when drag/sort story implemented
          tooltipContent:
            "If multiple approvers are set, the expense will move through the approval chain in the order specified.",
          // TODO Uncomment when drag/sort story implemented and remove above
          // tooltipContent:
          //   'If multiple approvers are set, the expense will move through the approval chain in the order specified. Drag to reorder the chain of approvers.',
        },
        onGetUsersOptions: handleGetUsersOptions,
      },
      [RuleType.AutoApprove]: {
        canRemove: false,
        canAdd: false,
        hideAddButton: true,
        shouldInitAction: false,
      },
    };

    return mapPropsToActionType[actionType];
  }, [actionType, actions]);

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

  const actionProps = {
    containerId,
    form,
    initialValue: actionList.find((item) => item.key === actionType),
    defaultValueLabel: "…",
    items: actions,
    canEdit: !ruleData,
    onUpsert: onUpsertAction,
    onRemove: onRemoveAction,
    onSetRuleType,
    actionList,
    onValidateAction: validateAction,
    ...actionPropsFromType,
  };

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      <Form id={containerId} onSubmit={handleSave} hideRequiredMark>
        {/* renderStartDateField() */}
        <ConditionBuilder {...conditionProps} />
        <ActionBuilder {...actionProps} />
        {renderDescription()}
        <ActionsWrapper>{getActions()}</ActionsWrapper>
      </Form>
    </SkeletonStyled>
  );
};

CustomApprovalRuleForm.fragments = {
  expenseFields: gql`
    fragment ExpenseFieldsFragment on ExpenseField {
      ID
      defaultValue
      name
      property
      isUserDefined
      isDeleted
      uiType
      canBeUsedOn
      useMultiSetMap
      values {
        name
      }
      field @client
      operators @client
      valuesQuery @client
    }
  `,
};

CustomApprovalRuleForm.propTypes = {
  form: PropTypes.object,
  currencyCode: PropTypes.string,
  data: PropTypes.object,
  loading: PropTypes.bool,
  onSave: PropTypes.func,
  onCancel: PropTypes.func,
  isSaving: PropTypes.bool,
  ruleData: PropTypes.object,
  getActions: PropTypes.func,
};

export default Form.create({})(CustomApprovalRuleForm);
