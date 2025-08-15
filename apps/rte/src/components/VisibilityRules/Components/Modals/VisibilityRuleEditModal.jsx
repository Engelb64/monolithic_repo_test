import { useState } from "react";
import gql from "graphql-tag";
import { cloneDeep, isEmpty } from "lodash";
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

const DeleteButton = styled(Button)`
  float: left;
`;

export const UPDATE_VISIBILITY_RULE = gql`
  mutation updateVisibilityRule(
    $fieldID: ID!
    $ruleID: ID!
    $input: VisibilityRuleUpdateInput!
    $injectusers: Boolean
  ) {
    updateVisibilityRule(
      fieldID: $fieldID
      ruleID: $ruleID
      input: $input
      injectusers: $injectusers
    ) {
      ID
      if
      conditions
    }
  }
`;

export const DELETE_VISIBILITY_RULE = gql`
  mutation deleteVisibilityRule($fieldID: ID!, $ruleID: ID!, $listItemIDs: [ID!]) {
    deleteVisibilityRule(fieldID: $fieldID, ruleID: $ruleID, listItemIDs: $listItemIDs) {
      ruleID
      listItemIDs
    }
  }
`;

const VisibilityRuleEditModal = ({
  form,
  currencyCode,
  fieldID,
  rule,
  name,
  listItems,
  listEntities,
  onSaveComplete,
  onCancel,
  onDeleteComplete,
  isExpenseType,
}) => {
  const [isShowingConfirmDialog, setShowingConfirmDialog] = useState(false);

  const getQueryObj = () => ({
    query: isExpenseType ? GET_EXPENSE_TYPE_FIELD_VALUES : GET_FIELD_LIST_VALUES,
    variables: isExpenseType
      ? {
          fieldID,
          showDeleted: true,
        }
      : null,
  });

  const updateCache = (proxy, { data: { deleteVisibilityRule } }) => {
    try {
      const cache = cloneDeep(
        proxy.readQuery({
          query: GET_EXPENSE_FIELD,
          variables: {
            id: fieldID,
          },
        }),
      );

      cache.expenseField.values = cache.expenseField.values.map((value) => {
        value.ruleIDs = value.ruleIDs.filter((ruleID) => ruleID !== rule.ID);
        return value;
      });

      proxy.writeQuery({
        query: GET_EXPENSE_FIELD,
        variables: {
          id: fieldID,
        },
        data: cache,
      });
    } catch (err) {
      API.logError(API.LogLevel.error, {
        message: "Failed to update Apollo cache on visibility rule delete.",
        details: {
          error: err,
          update: deleteVisibilityRule,
        },
      });
    }
  };

  const [updateRule, { loading: isSaving }] = useMutation(UPDATE_VISIBILITY_RULE);

  const [deleteRule, { loading: isDeleting }] = useMutation(DELETE_VISIBILITY_RULE, {
    update: updateCache,
  });

  const updateFieldListValues = (proxy, listItemIDs, prevRule, newRule) => {
    const query = getQueryObj();
    const cache = proxy.readQuery(query);
    // Useless, because GET_FIELD_LIST_VALUES is network-only ATM
    const expenseFieldValues = cloneDeep(cache.expenseFieldValues.items || []);
    cache.expenseFieldValues.items = expenseFieldValues.map((expenseFieldValue) => {
      if (!listItemIDs.includes(expenseFieldValue.ID)) {
        return expenseFieldValue;
      }
      if (isEmpty(expenseFieldValue.ruleIDs)) {
        expenseFieldValue.ruleIDs = [newRule.ID];
      } else if (!expenseFieldValue.ruleIDs.includes(newRule.ID)) {
        expenseFieldValue.ruleIDs = [
          ...expenseFieldValue.ruleIDs.filter((ID) => ID !== prevRule.ID),
          newRule.ID,
        ];
      } else if (expenseFieldValue.ruleIDs.includes(newRule.ID) && newRule.ID !== prevRule.ID) {
        expenseFieldValue.ruleIDs = [
          ...expenseFieldValue.ruleIDs.filter((ID) => ID !== prevRule.ID),
        ];
      }
      return expenseFieldValue;
    });

    proxy.writeQuery({
      ...query,
      data: { ...cache },
    });
  };

  const updateVisibilityRules = (proxy, prevRule, newRule) => {
    const cache = proxy.readQuery({
      query: GET_EXPENSE_FIELD,
      variables: { id: fieldID, injectusers: true, insertlistitems: false },
    });
    cache.expenseField.visibilityRules =
      prevRule.ID === newRule.ID
        ? [
            ...(cache.expenseField.visibilityRules || []).filter(({ ID }) => ID !== prevRule.ID),
            newRule,
          ]
        : [...(cache.expenseField.visibilityRules || []), newRule];

    proxy.writeQuery({
      query: GET_EXPENSE_FIELD,
      variables: { id: fieldID, injectusers: true, insertlistitems: false },
      data: { ...cache },
    });
  };

  const handleSaveData = async (updatedRule) => {
    try {
      const listItemIDs = listItems?.map(({ ID }) => ID);
      if (!isEmpty(listItemIDs)) {
        await updateRule({
          variables: {
            fieldID,
            ruleID: rule.ID,
            input: {
              ...updatedRule,
              conditions: updatedRule?.conditions?.map(JSON.stringify) ?? [],
              listItems: listItemIDs,
            },
            injectusers: true,
          },
          update: (proxy, { data: { updateVisibilityRule } }) => {
            try {
              updateFieldListValues(proxy, listItemIDs, rule, updateVisibilityRule);
              updateVisibilityRules(proxy, rule, updateVisibilityRule);
            } catch (err) {
              API.logError(API.LogLevel.error, {
                message: "Failed to update Apollo cache on field list items update.",
                details: {
                  error: err,
                  update: updateVisibilityRule,
                },
              });
            }
          },
        });
        Notifier.notification({
          type: "success",
          message: "Update visibility rule",
          description: "Visibility rule was updated successfully.",
        });
        onSaveComplete();
      }
    } catch {
      Notifier.notification({
        type: "error",
        message: `Update visibility rule`,
        description: `Failed to update visibility rule. Please try again.`,
      });
    }
  };

  const handleDeleteRule = async () => {
    try {
      const currentListItem = listItems[0];
      if (currentListItem) {
        await deleteRule({
          variables: {
            fieldID,
            ruleID: rule.ID,
            listItemIDs: [currentListItem.ID],
          },
          update: (proxy, { data: { deleteVisibilityRule } }) => {
            try {
              const query = getQueryObj();
              const cache = proxy.readQuery(query);
              // Useless, because GET_FIELD_LIST_VALUES is network-only ATM
              const expenseFieldValues = cloneDeep(cache.expenseFieldValues.items);
              cache.expenseFieldValues.items = expenseFieldValues.map((expenseFieldValue) => ({
                ...expenseFieldValue,
                ruleIDs: expenseFieldValue.ruleIDs.filter((ID) => {
                  if (
                    expenseFieldValue.ID === currentListItem.ID &&
                    ID === deleteVisibilityRule.ruleID
                  ) {
                    return false;
                  }
                  return true;
                }),
              }));

              proxy.writeQuery({
                ...query,
                data: { ...cache },
              });
            } catch (err) {
              API.logError(API.LogLevel.error, {
                message: "Failed to update Apollo cache on field list items update.",
                details: {
                  error: err,
                  update: deleteVisibilityRule,
                },
              });
            }
          },
        });
        Notifier.notification({
          type: "success",
          message: "Delete visibility rule",
          description: "Visibility rule was deleted successfully.",
        });
        onDeleteComplete();
      }
    } catch {
      Notifier.notification({
        type: "error",
        message: `Delete visibility rule`,
        description: `Failed to delete visibility rule. Please try again.`,
      });
    }
  };

  const getActions = () => [
    <DeleteButton
      id="delete-rule-btn"
      key="delete-rule-btn"
      type="danger"
      size="large"
      ghost
      onClick={() => setShowingConfirmDialog(true)}
    >
      Delete rule
    </DeleteButton>,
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
        <div>Edit visibility rule{additionalTitle}</div>
        <SmallTitle>{listItems.map((item) => item.name).join(", ")}</SmallTitle>
      </>
    );
  };

  return (
    <>
      <Modal width="60rem" visible title={renderModalTitle()} footer={null}>
        <VisibilityRuleForm
          form={form}
          ruleData={rule}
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
      <Modal
        visible={isShowingConfirmDialog}
        title="Delete visibility rule"
        okText="Delete rule"
        onOk={handleDeleteRule}
        okButtonProps={{
          type: "danger",
          loading: isDeleting,
          "data-testid": "confirm-delete-rule-btn",
        }}
        onCancel={() => setShowingConfirmDialog(false)}
        cancelButtonProps={{ type: "cancel" }}
      >
        Are you sure you want to remove this visibility rule? You cannot undo this action.
      </Modal>
    </>
  );
};

VisibilityRuleEditModal.propTypes = {
  form: PropTypes.object,
  currencyCode: PropTypes.string,
  fieldID: PropTypes.string,
  rule: PropTypes.object,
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
  onDeleteComplete: PropTypes.func,
  isExpenseType: PropTypes.bool,
};

export default Form.create({})(VisibilityRuleEditModal);
