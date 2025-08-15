import gql from "graphql-tag";
import { cloneDeep } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Button, Form, Modal, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { GET_EXPENSE_TYPE_FIELD_VALUES } from "../../../../common/useExpenseTypes";
import { GET_EXPENSE_FIELD, GET_FIELD_LIST_VALUES } from "../../../../services/graphql/queries";
import API from "../../../../services/rest/api";
import VisibilityRuleForm from "../../../VisibilityRuleForm";

const SmallTitle = styled.div`
  font-size: 0.75rem;
  color: ${Colors.monumental};
  font-weight: normal;
`;

export const REPLACE_VISIBILITY_RULE = gql`
  mutation replaceVisibilityRule(
    $fieldID: ID!
    $input: VisibilityRuleInput!
    $injectusers: Boolean
  ) {
    replaceVisibilityRule(fieldID: $fieldID, input: $input, injectusers: $injectusers) {
      ID
      conditions
      if
    }
  }
`;

const VisibilityRuleReplaceModal = ({
  form,
  currencyCode,
  fieldID,
  name,
  listItems,
  listEntities,
  onSaveComplete,
  onCancel,
  isExpenseType,
}) => {
  const [replaceRule, { loading: isSaving }] = useMutation(REPLACE_VISIBILITY_RULE);

  const getQueryObj = () => ({
    query: isExpenseType ? GET_EXPENSE_TYPE_FIELD_VALUES : GET_FIELD_LIST_VALUES,
    variables: isExpenseType
      ? {
          fieldID,
          showDeleted: true,
        }
      : null,
  });

  const updateFieldListValues = (proxy, listItemIDs, newRule) => {
    const query = getQueryObj();
    const cache = proxy.readQuery(query);
    // Useless, because GET_FIELD_LIST_VALUES is network-only ATM
    const expenseFieldValues = cloneDeep(cache.expenseFieldValues.items || []);
    cache.expenseFieldValues.items = expenseFieldValues.map((expenseFieldValue) => {
      const { ruleIDs, ID } = expenseFieldValue;
      return {
        ...expenseFieldValue,
        ruleIDs: listItemIDs.includes(ID) ? [newRule.ID] : ruleIDs,
      };
    });

    proxy.writeQuery({
      ...query,
      data: { ...cache },
    });
  };

  const updateVisibilityRules = (proxy, listItemIDs, newRule) => {
    const cache = proxy.readQuery({
      query: GET_EXPENSE_FIELD,
      variables: {
        id: fieldID,
        injectusers: true,
        insertlistitems: false,
      },
    });
    const existingRules = cache.expenseField.visibilityRules || [];
    cache.expenseField.visibilityRules = [...existingRules, newRule];

    proxy.writeQuery({
      query: GET_EXPENSE_FIELD,
      variables: {
        id: fieldID,
        injectusers: true,
        insertlistitems: false,
      },
      data: { ...cache },
    });
  };

  const handleSaveData = async (newRule) => {
    const listItemIDs = listItems.map((item) => item.ID);
    try {
      await replaceRule({
        variables: {
          fieldID,
          input: {
            ...newRule,
            conditions: newRule?.conditions?.map(JSON.stringify) ?? [],
            listItems: listItems.map((item) => item.ID),
          },
          injectusers: true,
        },
        update: (proxy, { data: { replaceVisibilityRule } }) => {
          try {
            updateFieldListValues(proxy, listItemIDs, replaceVisibilityRule);
            updateVisibilityRules(proxy, listItemIDs, replaceVisibilityRule);
          } catch (err) {
            API.logError(API.LogLevel.error, {
              message: "Failed to update Apollo cache on visibility rule update.",
              details: {
                error: err,
                update: replaceVisibilityRule,
              },
            });
          }
        },
      });
      Notifier.notification({
        type: "success",
        message: "Replace visibility rules",
        description: "Visibility rules replaced successfully.",
      });
      onSaveComplete();
    } catch {
      Notifier.notification({
        type: "error",
        message: `Replace visibility rules`,
        description: `Failed to replace field rules. Please try again.`,
      });
    }
  };

  const getActions = () => [
    <Button
      id="cancel-rule-btn"
      key="cancel-rule-btn"
      type="cancel"
      size="large"
      onClick={onCancel}
    >
      Cancel
    </Button>,
    <Button
      id="save-rule-btn"
      key="save-rule-btn"
      data-testid="save-rule-btn"
      type="primary"
      size="large"
      loading={isSaving}
      htmlType="submit"
    >
      Save
    </Button>,
  ];

  const title = isExpenseType ? "expense types" : "items";

  const renderModalTitle = () => {
    const additionalTitle = listItems.length > 1 ? ` - ${listItems.length} ${title} selected` : "";
    return (
      <>
        <div>Replace visibility rules{additionalTitle}</div>
        <SmallTitle>{listItems.map((item) => item.name).join(", ")}</SmallTitle>
      </>
    );
  };

  return (
    <Modal width="60rem" visible title={renderModalTitle()} footer={null}>
      <VisibilityRuleForm
        form={form}
        actionButtons={getActions()}
        currencyCode={currencyCode}
        fieldName={name}
        listItems={listItems}
        listEntities={listEntities}
        isSaving={isSaving}
        onSave={handleSaveData}
        isExpenseType={isExpenseType}
      />
    </Modal>
  );
};

VisibilityRuleReplaceModal.propTypes = {
  form: PropTypes.object,
  currencyCode: PropTypes.string,
  fieldID: PropTypes.string,
  name: PropTypes.string,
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
  onSaveComplete: PropTypes.func,
  onCancel: PropTypes.func,
  isExpenseType: PropTypes.bool,
};

export default Form.create({})(VisibilityRuleReplaceModal);
