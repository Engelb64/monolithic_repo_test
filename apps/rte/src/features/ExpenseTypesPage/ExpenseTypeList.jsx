import { useCallback, useEffect, useMemo, useState } from "react";
import gql from "graphql-tag";
import { get, kebabCase } from "lodash";
import PropTypes from "prop-types";
import Highlighter from "react-highlight-words";
import { useMediaQuery } from "react-responsive";
import styled from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { Menu } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import EyeIcon from "../../assets/imgs/eye.svg?react";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import useConditionBuilderContext from "../../common/useConditionBuilderContext";
import useEditableFieldListItems from "../../common/useEditableFieldListItems";
import ComponentError from "../../components/ComponentError";
import DrillDownLink from "../../components/Dashboards/DrillDownLink";
import useSelectedRows from "../../components/Table/useSelectedRows";
import VisibilityRules from "../../components/VisibilityRules";
import { DIALOG_KEY } from "../../utils/constants";
import { deepParseJson } from "../../utils/deepParseJson";

const { TABLET_LANDSCAPE } = MQBreakPoints;

export const EyeButton = styled.button`
  background-color: transparent;
  border: 0;
  margin-left: 0.5rem;
  cursor: pointer;
  padding: 0;

  :focus {
    outline: none;
  }
`;

const GreyText = styled.span`
  color: ${Colors.monumental};
`;

const RedText = styled.span`
  color: ${Colors.danger_red};
`;

const HighlighterStyled = sansProps(styled, { isDeactivated: true })(Highlighter)`
  ${({ isDeactivated }) =>
    isDeactivated &&
    `
    color: ${Colors.monumental};
  
    &:after {
      font-size: 0.6rem;
      font-weight: bold;
      margin-left: 0.5rem;
      text-transform: uppercase;
      content: 'Deactivated';
  `}
`;

const ConnectorWaring = styled.div`
  font-size: 0.75rem;
  text-align: left;
  margin-left: 0.75rem;
  color: ${Colors.danger_red};
  display: inline;
`;

const ExpenseTypeList = (props) => {
  const {
    authUser,
    data,
    searchWord,
    showDeactivated,
    loading,
    error,
    onEdit,
    onDeactivate,
    expenseType,
    toggleExpenseTypes,
    erpConnector,
    disabled,
  } = props;
  const [sortOrder, setSortOrder] = useState("ascend");
  const isDesktopOrLaptop = useMediaQuery({
    query: TABLET_LANDSCAPE.query,
  });

  const handleEdit = useCallback(
    (ID) => {
      if (!disabled) {
        onEdit(ID);
      }
    },
    [disabled, onEdit],
  );

  const [{ selectedItems, selectedItemKeys }, setSelectedItems] = useSelectedRows([]);

  const deselectAll = useCallback(() => {
    setSelectedItems([]);
  }, [setSelectedItems]);

  const selectedItemsWithRules = useMemo(
    () => selectedItems.filter(({ ruleIDs }) => ruleIDs && ruleIDs.length),
    [selectedItems],
  );

  const { editableFieldItems, setEditableFieldItems } = useEditableFieldListItems();

  const [expenseTypes, setExpenseTypes] = useState(null);
  const [showDialogByKey, setShowDialogByKey] = useState(null);
  const [editableRule, setEditableRule] = useState(null);
  const [expandedRowKeys, setExpandedRowKeys] = useState([]);
  const canManuallyTriggerSync = useFlag("allow-manually-trigger-erp-sync");

  useEffect(() => {
    let filterResult = data;
    if (!showDeactivated) {
      filterResult = filterResult.filter((item) => !item.isDeleted);
    }
    if (!searchWord) {
      setExpenseTypes(filterResult);
      return;
    }
    const word = searchWord.toLowerCase();
    const searchResult = filterResult.filter((e) => e.name.toLowerCase().includes(word));
    setExpenseTypes(searchResult);
  }, [data, searchWord, showDeactivated]);

  const handleEditRule = useCallback(
    (ruleID, editableListItems) => {
      const rule = expenseType?.expenseField
        ? expenseType?.expenseField?.visibilityRules.find((item) => item.ID === ruleID)
        : [];
      setEditableFieldItems(editableListItems);
      setEditableRule(deepParseJson(rule));
    },
    [expenseType, setEditableFieldItems],
  );

  const currencyCode = useMemo(() => get(authUser, "organization.currencyCode"), [authUser]);

  const closeRuleEditModal = useCallback(() => {
    setEditableFieldItems(null);
    setEditableRule(null);
    toggleExpenseTypes();
  }, [setEditableFieldItems, toggleExpenseTypes]);

  const closeAddAndReplaceRuleModal = useCallback(() => {
    setEditableFieldItems(null);
    setShowDialogByKey(null);
    toggleExpenseTypes();
  }, [setEditableFieldItems, toggleExpenseTypes]);

  const closeRuleEditModalAfterDelete = useCallback(() => {
    const currentField = editableFieldItems[0];

    currentField.ruleIDs.length === 1 &&
      setExpandedRowKeys(expandedRowKeys.filter((rowKey) => rowKey !== editableFieldItems[0].ID));
    setEditableFieldItems(null);
    setEditableRule(null);
    toggleExpenseTypes();
  }, [editableFieldItems, expandedRowKeys, setEditableFieldItems, toggleExpenseTypes]);

  const {
    expenseFields,
    unusedExpenseFields,
    context = {},
    loading: conditionBuilderContextLoading,
  } = useConditionBuilderContext("visibilityRule", expenseType?.expenseField.property, true);

  const onCompleteAddRulesToListItems = () => {
    closeAddAndReplaceRuleModal();
    deselectAll();
  };

  if (error) return <ComponentError size="large" />;

  const toggleShowingVisibilityRules = (event, item) => {
    event.preventDefault();
    const isOpened = expandedRowKeys.includes(item);
    let newExpenseRowKeys;
    newExpenseRowKeys = isOpened
      ? expandedRowKeys.filter((rowKey) => rowKey !== item)
      : [...expandedRowKeys, item];
    setExpandedRowKeys(newExpenseRowKeys);
  };

  const getActiveListItems = (list) => list.filter(({ isDeleted }) => !isDeleted);

  const getDeactivatedListItems = (list) => list.filter(({ isDeleted }) => isDeleted);

  const handleAddVisibilityRule = (fieldItems, dialogKey) => {
    setEditableFieldItems(fieldItems);
    setShowDialogByKey(dialogKey);
  };

  const handleTableChange = (pagination, filters, sorter) => {
    setSortOrder(sorter.order || "ascend");
  };

  const getActionItems = (rec) => {
    const menuItems = [];

    menuItems.push(
      {
        actionLabel: "Edit expense type",
        onClick: () => handleEdit(rec.ID),
        ariaLabel: `Edit expense type ${rec.name}`,
      },
      {
        actionLabel: "Add visibility rule",
        onClick: () => handleAddVisibilityRule([rec], DIALOG_KEY.AddVisibilityRule),
        ariaLabel: `Add visibility rule to ${rec.name}`,
      },
      {
        actionLabel: "Deactivate",
        onClick: () => onDeactivate(rec),
        render: () => <RedText>Deactivate</RedText>,
        ariaLabel: `Deactivate expense type ${rec.name}`,
      },
    );

    return menuItems.map((m) => {
      const id = `${kebabCase(m.actionLabel)}-${rec.ID}`;
      return (
        <Menu.Item key={id} id={id} disabled={m.disabled} onClick={m.onClick}>
          {m.render ? m.render() : m.actionLabel}
        </Menu.Item>
      );
    });
  };

  const getColumns = (renderActions) => {
    const cols = [
      {
        title: "Expense type",
        dataIndex: "name",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        sortOrder,
        sorter: (a, b) => {
          const nameA = a.name.toLowerCase();
          const nameB = b.name.toLowerCase();
          if (nameA < nameB) {
            return -1;
          }
          if (nameA > nameB) {
            return 1;
          }
          return 0;
        },
        onCell: (record) => ({
          "aria-label": `Expense type name: ${record.name}${record.isDeleted ? ", deactivated" : ""}`,
          role: "cell",
        }),
        render: (val, rec) => (
          <>
            <DrillDownLink
              data-testid="expense-type-link"
              onClick={() => {
                handleEdit(rec.ID);
              }}
              aria-label={`Edit expense type ${val}${rec.isDeleted ? ", deactivate" : ""}`}
            >
              <HighlighterStyled
                isDeactivated={rec.isDeleted}
                highlightStyle={{
                  backgroundColor: Colors.highlight_yellow,
                  padding: 0,
                }}
                searchWords={[searchWord]}
                autoEscape
                textToHighlight={val}
              />
            </DrillDownLink>
            {erpConnector && canManuallyTriggerSync && !rec.externalID && (
              <ConnectorWaring>Not from {erpConnector.name}</ConnectorWaring>
            )}
            {!!rec.ruleIDs?.length && !!expenseType?.expenseField?.visibilityRules?.length && (
              <EyeButton
                data-testid={`show-rules-${rec.ID}`}
                type="button"
                onClick={(event) => toggleShowingVisibilityRules(event, rec.ID)}
              >
                <EyeIcon />
              </EyeButton>
            )}
          </>
        ),
      },
      {
        title: "General ledger mapping",
        dataIndex: "glCode",
        className: "wrap-text",
        render: (val) => val && <GreyText>{`${val.code} - ${val.name}`}</GreyText>,
      },
      {
        key: "actions",
        width: "4%",
        hideOnSmall: true,
        render: (val, rec) => renderActions(rec),
      },
    ];
    return cols.filter(({ hideOnSmall = false }) => !(isDesktopOrLaptop && hideOnSmall));
  };

  const handleReactivationSelectedItems = (selectedItem) => {
    console.log(selectedItem, selectedItems);
  };

  return (
    <VisibilityRules
      mode={disabled ? "view" : "edit"}
      loading={loading || conditionBuilderContextLoading}
      context={context}
      listItems={expenseTypes}
      itemField={expenseType?.expenseField}
      getColumns={getColumns}
      itemFields={expenseFields}
      deselectAll={deselectAll}
      currencyCode={currencyCode}
      editableRule={editableRule}
      isRenderTable
      isExpenseType
      selectedItems={selectedItems}
      getActionItems={getActionItems}
      handleEditRule={handleEditRule}
      expandedRowKeys={expandedRowKeys}
      showDialogByKey={showDialogByKey}
      setSelectedItems={setSelectedItems}
      selectedItemKeys={selectedItemKeys}
      handleTableChange={handleTableChange}
      setExpandedRowKeys={setExpandedRowKeys}
      getActiveListItems={getActiveListItems}
      editableFieldItems={editableFieldItems}
      closeRuleEditModal={closeRuleEditModal}
      unusedExpenseFields={unusedExpenseFields}
      selectedItemsWithRules={selectedItemsWithRules}
      getDeactivatedListItems={getDeactivatedListItems}
      handleAddVisibilityRule={handleAddVisibilityRule}
      closeAddAndReplaceRuleModal={closeAddAndReplaceRuleModal}
      toggleShowingVisibilityRules={toggleShowingVisibilityRules}
      closeRuleEditModalAfterDelete={closeRuleEditModalAfterDelete}
      onCompleteAddRulesToListItems={onCompleteAddRulesToListItems}
      setShowDeactivateConfirmDialog={handleReactivationSelectedItems}
      handleReactivationSelectedItems={handleReactivationSelectedItems}
      visibilityRules={expenseType?.expenseField?.visibilityRules ?? []}
    />
  );
};

ExpenseTypeList.fragments = {
  expenseType: gql`
    fragment ExpenseTypeListFragment on ExpenseType {
      ID
      name
      isDeleted
      glCode {
        ID
        code
        name
      }
    }
  `,
};

ExpenseTypeList.propTypes = {
  data: PropTypes.array,
  error: PropTypes.object,
  onEdit: PropTypes.func,
  loading: PropTypes.bool,
  authUser: PropTypes.object,
  searchWord: PropTypes.string,
  expenseType: PropTypes.object,
  onDeactivate: PropTypes.func,
  toggleExpenseTypes: PropTypes.func,
  showDeactivated: PropTypes.bool,
  erpConnector: PropTypes.object,
  disabled: PropTypes.bool,
};

export default ExpenseTypeList;
