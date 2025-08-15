import { useMemo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { DescriptionFormat, generateFieldRule } from "@core/rule-builder";
import { Button, Icon, Inline, List } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { deepParseJson } from "../../utils/deepParseJson";
import { processFieldRule } from "../../utils/fieldRules";

const InlineStyled = styled(Inline)`
  align-items: flex-end !important;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid ${Colors.lunar_gray};
`;

const RuleDescription = styled(Button)`
  white-space: normal;
  text-align: left;
  margin-left: -1rem;
  font-size: 0.75rem;
  height: auto;

  &:not(.ant-btn-background-ghost, [disabled]) {
    color: ${Colors.monumental} !important;
  }
`;

const WrapRulesList = styled.div`
  padding-left: 1.25rem;
  font-size: 0.75rem;
  color: ${Colors.monumental};

  && {
    .ant-list-item {
      border-bottom-color: ${Colors.bg_gray};
    }
  }
`;

const Warning = styled.p`
  font-size: 0.75rem;
  color: ${Colors.danger_red};
  vertical-align: middle;
  margin-top: 0.25rem;

  .anticon {
    font-size: 0.9rem;
    margin-right: 0.2rem;
  }
`;

const VisibilityRuleList = ({
  listEntities,
  currencyCode,
  visibilityRules,
  ruleIDs,
  editableListItems,
  onEditRule,
}) => {
  const parsedRules = useMemo(
    () => (visibilityRules ? deepParseJson(visibilityRules) : []),
    [visibilityRules],
  );

  const rules = useMemo(() => {
    const { expenseFields, unusedExpenseFields, ...restLists } = listEntities;
    const metaData = {
      fields: [...expenseFields, ...unusedExpenseFields],
      context: restLists,
      currencyCode,
      transformActions: () => [
        {
          valueLabel: "visible",
        },
      ],
    };

    return ruleIDs
      .map((ID) => parsedRules.find((visibilityRule) => visibilityRule.ID === ID))
      .map((item) => {
        const processedRule = processFieldRule(item, metaData);
        const visibleRule = generateFieldRule({
          actions: processedRule.actions,
          conditions: processedRule.conditions,
          logicalOperator: processedRule.logicalOperator,
          fieldName: "",
          descriptionFormat: DescriptionFormat.ActionBeforeCondition,
        });
        const ruleProperties = item?.conditions?.map(({ property }) => property);
        // filter option "Attached" and "Marked as missing" from unusedExpenseFields
        // because even though these fields hasn't canBeUsedOn visibilityRules we still should support them
        const filteredUnusedExpenseFields = unusedExpenseFields.filter(
          ({ property }) =>
            property !== "hasReceipts" && property !== "receiptAffidavit.receiptAffidavitAvailable",
        );
        const isRuleIsUsingInMapping = filteredUnusedExpenseFields.find(({ property }) =>
          ruleProperties?.includes(property),
        );

        return {
          ...visibleRule,
          ID: item?.ID,
          note: isRuleIsUsingInMapping ? "Note: This rule references a mapped field." : "",
        };
      });
  }, [listEntities, currencyCode, ruleIDs, parsedRules]);

  return (
    <WrapRulesList>
      <InlineStyled left="Visibility rules" leftStyle={{ color: Colors.monumental }} />
      <List
        size="small"
        itemLayout="horizontal"
        dataSource={rules}
        renderItem={(item) => (
          <List.Item>
            <RuleDescription type="link" onClick={() => onEditRule(item.ID, editableListItems)}>
              {item.description}
              {item.note ? (
                <Warning>
                  <Icon type="exclamation-circle" theme="filled" />
                  {item.note}
                </Warning>
              ) : null}
            </RuleDescription>
          </List.Item>
        )}
      />
    </WrapRulesList>
  );
};

VisibilityRuleList.propTypes = {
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
            ruleIDs: PropTypes.arrayOf(PropTypes.string),
          }),
        ),
      }),
    ),
    unusedExpenseFields: PropTypes.arrayOf(
      PropTypes.shape({
        ID: PropTypes.string,
        property: PropTypes.string,
        name: PropTypes.string,
        uiType: PropTypes.string,
        values: PropTypes.arrayOf(
          PropTypes.shape({
            ID: PropTypes.string,
            name: PropTypes.string,
            ruleIDs: PropTypes.arrayOf(PropTypes.string),
          }),
        ),
      }),
    ),
  }),
  currencyCode: PropTypes.string,
  ruleIDs: PropTypes.arrayOf(PropTypes.string),
  visibilityRules: PropTypes.arrayOf(
    PropTypes.shape({
      ID: PropTypes.string,
      conditions: PropTypes.any,
      if: PropTypes.string,
    }),
  ),
  editableListItems: PropTypes.arrayOf(
    PropTypes.shape({
      ID: PropTypes.string,
      name: PropTypes.string,
    }),
  ),
  onEditRule: PropTypes.func,
};

export default VisibilityRuleList;
