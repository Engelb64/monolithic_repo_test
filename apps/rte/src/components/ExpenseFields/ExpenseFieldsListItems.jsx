import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import gql from "graphql-tag";
import { debounce, get, isEmpty, kebabCase } from "lodash";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import ReactDOM from "react-dom";
import styled from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { Button } from "@core/ui";
import { Checkbox, Icon, Menu, Modal, Notifier, Tag, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import EyeIcon from "../../assets/imgs/eye.svg?react";
import ERPConnectorsContext from "../../common/contexts/ERPConnectorsContext";
import withAuthUser from "../../common/core-refactor/withUserAuth";
import ExpenseFieldContext from "../../common/ExpenseFieldContext";
import useConditionBuilderContext from "../../common/useConditionBuilderContext";
import useEditableFieldListItems from "../../common/useEditableFieldListItems";
import useFieldListValues from "../../common/useFieldListValues";
import { useImportCSV } from "../../common/useImportCSV";
import { ListItemSyncStatus } from "../../features/IntegrationsSetupPage/style";
import { GET_FIELD_LIST_VALUES_COUNT, IMPORT_LIST_ITEMS_CSV } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { DIALOG_KEY } from "../../utils/constants";
import { deepParseJson } from "../../utils/deepParseJson";
import ImportCSVModal from "../ImportCSV/ImportCSVDialog";
import { ErrorIcon } from "../ProgressStatusIcons";
import SearchBox from "../SearchBox";
import useSelectedRows from "../Table/useSelectedRows";
import VisibilityRules from "../VisibilityRules";
import EditableListItem from "./EditableListItem";
import NewListItem from "./NewListItem";
import { NewListItemWithDescription } from "./NewListItemWithDescription";

const SpanStyled = styled.div`
  margin: 1.5rem 0 0;
  display: block;
`;

const SearchStyled = styled.div`
  width: 18.75rem;
  margin-bottom: 1rem;
`;

const ConnectorName = styled.div`
  font-size: 0.75rem;
  text-align: left;
  margin-bottom: 0.75rem;
  color: ${Colors.monumental};
`;

const ConnectorWaring = styled.div`
  font-size: 0.75rem;
  text-align: left;
  margin-left: 0.75rem;
  color: ${Colors.danger_red};
  display: inline;
`;

const ConnectorSyncDate = styled.div`
  font-size: 0.75rem;
  text-align: right;
  margin-bottom: 0.75rem;
  color: ${Colors.monumental};
`;

const CheckedIconStyled = styled(Icon)`
  margin-right: 0.5rem;
  color: #008c73;
`;

const ErrorIconStyled = styled(ErrorIcon)`
  margin-right: 0.5rem;
`;

const CheckboxStyled = sansProps(styled)(Checkbox)`
  margin-bottom: 0.75rem !important;
  margin-left: 1.375rem !important;
`;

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

export const DefaultTag = styled(Tag)`
  && {
    color: ${Colors.monumental};
    font-size: 0.6rem;
    font-weight: bold;
    margin-left: 0.5rem;
    padding: 0;
    text-transform: uppercase;
    border: none;
    background-color: transparent;
  }
`;

const getStatusCellColor = (isDeleted, isStatusCol) => {
  if (!isDeleted) {
    return isStatusCol ? Colors.success_green : "inherit";
  }
  return Colors.monumental;
};

export const StatusCellStyled = styled.span`
  color: ${({ isDeleted, isStatusCol = false }) =>
    getStatusCellColor(isDeleted, isStatusCol)} !important;
`;

export const EditableDivStyled = styled.div`
  display: inline-block;
  min-width: 1.875rem;
  min-height: 1.25rem;
`;

export const GET_ERP_SOURCE_TYPE_ERRORS = gql`
  query erpSourceTypes {
    erpSourceTypes {
      syncDateTime
      sourceType
      error
    }
  }
`;

const ExpenseFieldsListItems = ({
  authUser,
  expenseField,
  defaultValue,
  onUpdateListItems,
  onSetDefaultValue,
  expenseFieldRefetch,
  mode,
}) => {
  const [editableRule, setEditableRule] = useState(null);
  const [editedRule, setEditedRule] = useState({});
  const [showDialogByKey, setShowDialogByKey] = useState(null);
  const [expandedRowKeys, setExpandedRowKeys] = useState([]);
  const [listItemForDeactivation, setListItemForDeactivation] = useState(null);
  const [showDeactivateConfirmDialog, setShowDeactivateConfirmDialog] = useState(false);
  const [totalItems, setTotalItems] = useState(0);
  const [includeVisibilityRules, setIncludeVisibilityRules] = useState(false);
  const [downloadErrorData, setDownloadErrorData] = useState({ error: null });
  const releaseListItemDescription = useFlag("release-list-item-description");
  const canManuallyTriggerSync = useFlag("allow-manually-trigger-erp-sync");
  const { actionsRef } = useContext(ExpenseFieldContext);

  const countRequestParams = useMemo(
    () => ({
      requestName: "expenseFieldValuesCount",
      query: GET_FIELD_LIST_VALUES_COUNT,
      variables: {
        fieldID: expenseField?.ID,
      },
    }),
    [expenseField],
  );

  const setImportDownloadErrorData = (errorData) => {
    setDownloadErrorData({ error: errorData });
  };

  const [{ selectedItems, selectedItemKeys }, setSelectedItems] = useSelectedRows([]);

  const {
    paginationParams,
    data: listItems,
    visibilityRules,
    loading,
    addNewListItem,
    renameListItem,
    deactivateListItems,
    reactivateListItems,
    search,
    refetch,
    setPageNumber,
    showDeleted,
    setShowDeletedFieldValues,
  } = useFieldListValues(expenseField);

  const {
    newListItem,
    showNewListItem,
    getNewListItemName,
    setNewListItemDescription,
    getNewListItemDescription,
    setNewListItemName,
    clearNewListItem,
    hideNewListItem,
    setEditableItemError,
    editableItemError,
    clearEditableItemError,
    resetEditableListItem,
    editableListItem,
    setEditableListItem,
    setNextEditableListItem,
    editableFieldItems,
    setEditableFieldItems,
  } = useEditableFieldListItems();

  const [searchWord, setSearch] = useState("");

  const bottomRef = useRef();

  useEffect(() => {
    if (newListItem) {
      scrollToBottom();
    }
  }, [newListItem, listItems]);

  const selectedItemsWithRules = useMemo(
    () => selectedItems.filter(({ ruleIDs }) => ruleIDs?.length),
    [selectedItems],
  );

  const currencyCode = useMemo(() => get(authUser, "organization.currencyCode"), [authUser]);

  const deselectAll = useCallback(() => {
    setSelectedItems([]);
  }, [setSelectedItems]);

  const debounceSearch = useMemo(
    () => expenseField && debounce(search, 300),
    [expenseField, search],
  );

  const {
    expenseFields,
    unusedExpenseFields,
    context = {},
    loading: loadingConditionBuilderContext,
  } = useConditionBuilderContext(
    "visibilityRule",
    expenseField ? expenseField.property : null,
    true,
  );

  const { erpConnectors } = useContext(ERPConnectorsContext);

  const connector = useMemo(() => {
    let conn = null;

    if (expenseField?.connectorID) {
      conn = erpConnectors.find((c) => c.ID === expenseField.connectorID);
    }

    if (!conn && expenseField?.connectorTypeCode) {
      conn = erpConnectors.find((c) => c.type === expenseField.connectorTypeCode);
    }

    return conn || null;
  }, [expenseField, erpConnectors]);

  const connectedERP = useMemo(() => {
    let conn;

    if (erpConnectors) {
      conn = erpConnectors.find((c) => c.connected);
    }

    return conn;
  }, [erpConnectors]);

  const { data, loading: isGettingSourceTypes } = useQuery(GET_ERP_SOURCE_TYPE_ERRORS, {
    skip: !connectedERP,
  });

  const erpSourceTypes = get(data, "erpSourceTypes", []);
  const matchToSourceType = () => {
    if (!expenseField?.connectorTypeCode && !expenseField?.connectorID) {
      return null;
    }

    return erpSourceTypes.find(({ sourceType }) => sourceType === expenseField.connectorDimension);
  };

  const { error: sourceTypeError, syncDateTime: sourceTypeUpdate } = matchToSourceType() || {};

  const handleAddListItemClick = () => {
    showNewListItem();
    setEditableItemError("");
  };

  const getAddItemButton = () =>
    connector ? null : (
      <Button
        id="add-list-item-btn"
        data-testid="add-list-item-btn"
        text="Add list item"
        variant={actionsRef ? "primary" : "secondary"}
        iconName="Plus"
        iconPosition="left"
        size={actionsRef ? "large" : undefined}
        onClick={handleAddListItemClick}
        disabled={mode === "view"}
        type="button"
      />
    );

  const {
    setShowImportModal,
    setManualImportLoadingState,
    setImportError,
    bucketInfo,
    deactivateExistingItems,
    setDeactivateItemsCheckbox,
    deactivateVisibilityRules,
    setDeactivateVisibilityRulesCheckbox,
    disabledDeactivateVisibilityRulesCheckbox,
    setDisabledDeactivateVisibilityRulesCheckbox,
    manualImportLoadingState,
    importError,
    showImportModal,
    setBucketInfo,
    getItemsCount,
  } = useImportCSV();

  const onSuccess = async (totalCount) => {
    await expenseFieldRefetch();
    await refetch();
    Notifier.notification({
      type: "success",
      message: "Import successful",
      description: `${totalCount} new ${expenseField.name} list items have been imported and saved.`,
    });
  };

  const [importListItemsCSV, { loading: isLoadingListItems }] = useMutation(IMPORT_LIST_ITEMS_CSV, {
    onCompleted: async (res) => {
      setManualImportLoadingState(true);
      const jobID = get(res, "importListItems.ID");
      await API.checkImportListItemsJobStatus({
        jobID,
        isExpenseTypesImport: false,
        onSuccess: async () => {
          const { totalCount } = await getItemsCount(countRequestParams);
          await onSuccess(totalCount - totalItems);
          setImportError(null);
          setManualImportLoadingState(false);
          setDeactivateItemsCheckbox(false);
          setDeactivateVisibilityRulesCheckbox(false);
          setDisabledDeactivateVisibilityRulesCheckbox(false);
          setShowImportModal(false);
          setPageNumber(1);
        },
        onError: (error) => {
          setImportError(error);
          setManualImportLoadingState(false);
          if (downloadErrorData.error?.downloadURI) {
            setShowImportModal(false);
          }
        },
        setValidationError: async (err) => {
          await expenseFieldRefetch();
          await refetch();
          setImportDownloadErrorData(err);
          setManualImportLoadingState(false);
        },
      });
    },
  });

  const onImportCSV = async () => {
    try {
      setExpandedRowKeys([]);
      const { totalCount } = await getItemsCount(countRequestParams);
      setTotalItems(totalCount);
      await importListItemsCSV({
        variables: {
          fieldID: expenseField.ID,
          fileName: bucketInfo.uriUpload.fileID,
          deactivateExistingItems,
          deactivateVisibilityRules,
          expenseTypesImport: false,
          importListItemsWithVisibilityRules:
            bucketInfo.importListItemsWithVisibilityRules ?? false,
        },
      });
    } catch (err) {
      API.logError(API.LogLevel.error, {
        message: "GraphQL error in importListItemsCSV mutation",
        details: {
          error: err,
          fieldID: expenseField.ID,
        },
      });
    }
  };

  const renderImportCSVComponent = () =>
    !connector && expenseField?.name ? (
      <ImportCSVModal
        fieldName={expenseField.name}
        uploading={(defaultArgs) =>
          API.uploadFieldListItemsFile({
            ...defaultArgs,
            fieldID: expenseField.ID,
          })
        }
        downloadAction={() => API.exportListItems(expenseField.ID, false, includeVisibilityRules)}
        isDownloadEnabled
        isLoading={isLoadingListItems || manualImportLoadingState}
        importError={importError}
        importAction={onImportCSV}
        showImportModal={showImportModal}
        setShowImportModal={setShowImportModal}
        setBucketInfo={setBucketInfo}
        deactivateExistingItems={deactivateExistingItems}
        setDeactivateItemsCheckbox={setDeactivateItemsCheckbox}
        deactivateVisibilityRules={deactivateVisibilityRules}
        setDeactivateVisibilityRulesCheckbox={setDeactivateVisibilityRulesCheckbox}
        disabledDeactivateVisibilityRulesCheckbox={disabledDeactivateVisibilityRulesCheckbox}
        setDisabledDeactivateVisibilityRulesCheckbox={setDisabledDeactivateVisibilityRulesCheckbox}
        setManualImportLoadingState={setManualImportLoadingState}
        setIncludeVisibilityRules={setIncludeVisibilityRules}
        buttonSize="large"
        isExportModal={!downloadErrorData.error}
        showVisibilityRulesCheckbox
        downloadErrorData={downloadErrorData}
        setImportDownloadErrorData={setImportDownloadErrorData}
        setImportError={setImportError}
        disableImport={mode === "view"}
      />
    ) : null;

  const getConnectorName = () =>
    connector ? <ConnectorName>Imported from {connector.name}</ConnectorName> : null;

  const getSyncStatus = () => {
    const formattedSyncDatetime =
      sourceTypeUpdate && moment(sourceTypeUpdate).format("h:mm A on MMMM DD, YYYY");

    if (sourceTypeError) {
      return (
        <ListItemSyncStatus>
          <Tooltip title={sourceTypeError} overlayStyle={{ "max-width": "18.75rem" }}>
            <ErrorIconStyled />A sync error has occurred {formattedSyncDatetime}
          </Tooltip>
        </ListItemSyncStatus>
      );
    }
    return (
      <ListItemSyncStatus>
        <CheckedIconStyled type="check-circle" theme="filled" />
        Auto-synced {formattedSyncDatetime}
      </ListItemSyncStatus>
    );
  };

  const renderConnectorSyncStatus = () =>
    connector ? <ConnectorSyncDate>{getSyncStatus()}</ConnectorSyncDate> : null;

  const handleSearch = (searchValue) => {
    setSearch(searchValue);
    debounceSearch(searchValue);
  };

  const handleEnterClick = (e) => e.key === "Enter" && e.preventDefault();

  const renderSearch = () =>
    !!expenseField && (
      <SearchStyled>
        <SearchBox value={searchWord} onSearch={handleSearch} onKeyPress={handleEnterClick} />
      </SearchStyled>
    );

  const getActiveListItems = (list) => list.filter(({ isDeleted }) => !isDeleted);

  const getDeactivatedListItems = (list) => list.filter(({ isDeleted }) => isDeleted);

  const scrollToBottom = () => {
    bottomRef.current.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const toggleShowingVisibilityRules = (event, item) => {
    event.preventDefault();
    const isOpened = expandedRowKeys.includes(item);
    let newExpenseRowKeys;
    newExpenseRowKeys = isOpened
      ? expandedRowKeys.filter((rowKey) => rowKey !== item)
      : [...expandedRowKeys, item];
    setExpandedRowKeys(newExpenseRowKeys);
  };

  const handleRenameListItem = async (itemName, itemDescription) => {
    const payload = {
      ID: editableListItem,
      name: itemName,
    };
    if (itemDescription) {
      payload.description = itemDescription;
    }
    const updatedListItems = await renameListItem(payload);
    if (!expenseField && updatedListItems) {
      // no expenseField when it's creation of new one
      onUpdateListItems(
        updatedListItems.map(({ name, description: desc }) => ({ name, description: desc })),
      );
    }
  };

  const handleAddNewItem = async (itemName, description) => {
    // it returns list items only for new list field
    // and doesn't for existing field
    const updatedListItems = await addNewListItem({
      ID: itemName,
      name: itemName,
      description,
    });
    // no expenseField yet when it's creation of new one
    if (!expenseField && updatedListItems) {
      // throw away temporal IDs
      onUpdateListItems(
        updatedListItems.map(({ name, description: desc }) => ({ description: desc, name })),
      );
    }
  };

  const handleTabKeyPress = async (newItemName, description) => {
    const newName = newItemName?.trim();
    const newDescritption = description?.trim();
    clearEditableItemError();
    setEditedRule({});
    if (isEmpty(newName)) {
      hideNewListItem();
      setNextEditableListItem(listItems);
    } else if (editableListItem) {
      // save changes of existing item
      try {
        await handleRenameListItem(newName, description);
        // set next item as editable
        setNextEditableListItem(listItems, newName);
      } catch {
        // error during list item renaming
        setEditableItemError("Item with the same name already exists");
      }
    } else {
      // create new item
      try {
        await handleAddNewItem(newName, newDescritption);
        // clear name of new list item
        clearNewListItem();
      } catch {
        setEditableItemError("Item with the same name already exists");
      }
    }
  };

  const handleEnterKeyPress = async (newItemName, newItemDescription) => {
    const newDescription = newItemDescription?.trim();
    const newName = newItemName?.trim();
    if (isEmpty(newName)) {
      setEditableItemError("Item name cannot be empty");
    } else {
      clearEditableItemError();
      if (editableListItem) {
        // save changes of existing item
        try {
          await handleRenameListItem(newName, newDescription);
          resetEditableListItem();
        } catch {
          // error during list item renaming
          setEditableItemError("Item with the same name already exists");
        }
      } else {
        // create new item
        try {
          await handleAddNewItem(newName, newDescription);
          hideNewListItem();
        } catch {
          setEditableItemError("Item with the same name already exists");
        }
      }
    }
  };

  const handleAddVisibilityRule = (fieldItems, dialogKey) => {
    setEditableFieldItems(fieldItems);
    setShowDialogByKey(dialogKey);
  };

  const handleDeactivate = async (entities) => {
    const filteredListItems = getActiveListItems(entities);
    const listItemIDs = filteredListItems.map(({ ID }) => ID);
    try {
      await deactivateListItems(expenseField.ID, listItemIDs);
      setShowDeactivateConfirmDialog(false);
      if (listItemForDeactivation) {
        setListItemForDeactivation(null);
      }
      if (selectedItems?.length) {
        deselectAll();
      }
      Notifier.notification(getMessages(true, filteredListItems).success);
    } catch {
      Notifier.notification(getMessages(true, filteredListItems).error);
    }
  };

  const handleReactivate = async (entities) => {
    const filteredListItems = getDeactivatedListItems(entities);
    const listItemIDs = filteredListItems.map(({ ID }) => ID);
    try {
      await reactivateListItems(expenseField.ID, listItemIDs);
      if (selectedItems?.length) {
        deselectAll();
      }
      Notifier.notification(getMessages(false, filteredListItems).success);
    } catch {
      Notifier.notification(getMessages(false, filteredListItems).error);
    }
  };

  const getMessages = (isDeactivation, entities) => {
    const actionName = isDeactivation ? "deactivating" : "reactivating";
    const entityName = entities.length > 1 ? "items" : "item";
    const prefixSuccessfulMsg =
      entities.length === 1 ? `${entities[0].name} list item` : `Selected list ${entityName}`;

    return {
      error: {
        type: "error",
        message: "Error",
        description: `We have encountered an issue ${actionName} selected list ${entityName}, please contact Center Support at support@getcenter.com.`,
      },
      success: {
        type: "success",
        message: `${prefixSuccessfulMsg} ${isDeactivation ? "deactivated" : "reactivated"}`,
        description: `${prefixSuccessfulMsg} ${entities.length > 1 ? "have" : "has"} been ${
          isDeactivation ? "deactivated" : "reactivated"
        } successfully.`,
      },
    };
  };

  const getListItemsForDeactivation = () =>
    listItemForDeactivation
      ? [listItemForDeactivation]
      : selectedItems.filter(({ isDeleted }) => !isDeleted);

  const handleDeactivationConfirmation = async () => {
    const itemsForDeactivation = getListItemsForDeactivation();
    await handleDeactivate(itemsForDeactivation);
  };

  const handleReactivationSelectedItems = async () => {
    await handleReactivate(selectedItems);
  };

  const handleDeactivateSingleListItem = (item) => {
    setShowDeactivateConfirmDialog(true);
    setListItemForDeactivation(item);
  };

  const closeAddAndReplaceRuleModal = useCallback(() => {
    setEditableFieldItems(null);
    setShowDialogByKey(null);
  }, [setEditableFieldItems]);

  const onCompleteAddRulesToListItems = () => {
    closeAddAndReplaceRuleModal();
    deselectAll();
  };

  const closeRuleEditModal = useCallback(() => {
    setEditableFieldItems(null);
    setEditableRule(null);
  }, [setEditableFieldItems]);

  const closeRuleEditModalAfterDelete = useCallback(() => {
    const currentField = editableFieldItems[0];

    currentField.ruleIDs.length === 1 &&
      setExpandedRowKeys(expandedRowKeys.filter((rowKey) => rowKey !== editableFieldItems[0].ID));
    setEditableFieldItems(null);
    setEditableRule(null);
  }, [editableFieldItems, expandedRowKeys, setEditableFieldItems]);

  const cancelDeactivationListItems = () => {
    if (listItemForDeactivation) {
      setListItemForDeactivation(null);
    }
    setShowDeactivateConfirmDialog(false);
  };

  const handleEditRule = useCallback(
    (ruleID, editableListItems) => {
      const rule = (visibilityRules ?? []).find((item) => item.ID === ruleID);
      setEditableFieldItems(editableListItems);
      setEditableRule(deepParseJson(rule));
    },
    [setEditableFieldItems, visibilityRules],
  );

  const renderDeactivateListItemConfirmModal = () => {
    const itemsForDeactivation = getListItemsForDeactivation();
    const entityName =
      itemsForDeactivation.length === 1
        ? `${itemsForDeactivation[0].name} list item`
        : `${itemsForDeactivation.length} list items`;
    return (
      <Modal
        visible={showDeactivateConfirmDialog}
        title={`Deactivate ${entityName}`}
        okText="Deactivate"
        onCancel={cancelDeactivationListItems}
        onOk={handleDeactivationConfirmation}
        okButtonProps={{
          type: "danger",
          loading,
          "data-testid": "deactivate-btn",
        }}
        cancelButtonProps={{
          "data-testid": "cancel-deactivation-btn",
        }}
      >
        Are you sure you want to deactivate {entityName}? You will not be able to reference this
        list item
        {itemsForDeactivation.length === 1 ? "" : "s"} in any expense forms or rules.
      </Modal>
    );
  };

  const getActionItems = (rec) => {
    const menuItems = [];
    if (rec.name === defaultValue) {
      menuItems.push({
        actionLabel: "Remove as default selection",
        onClick: () => onSetDefaultValue(null),
      });
    } else {
      menuItems.push({
        actionLabel: "Set as default selection",
        onClick: () => onSetDefaultValue(rec.name),
      });
    }
    if (expenseField) {
      menuItems.push({
        actionLabel: "Add visibility rule",
        onClick: () => handleAddVisibilityRule([rec], DIALOG_KEY.AddVisibilityRule),
      });
      if (rec.isDeleted) {
        menuItems.push({
          actionLabel: "Reactivate",
          onClick: () => handleReactivate([rec]),
        });
      } else {
        menuItems.push({
          actionLabel: "Deactivate",
          onClick: () => handleDeactivateSingleListItem(rec),
          style: { color: Colors.danger_red },
        });
      }
    }
    return menuItems.map((m) => {
      const id = `${kebabCase(m.actionLabel)}-${rec.ID}`;
      return (
        <Menu.Item
          data-testid={id}
          key={id}
          id={id}
          disabled={m.disabled}
          onClick={m.onClick}
          style={m.style}
        >
          {m.render ? m.render() : m.actionLabel}
        </Menu.Item>
      );
    });
  };

  const NewListItemComponent = releaseListItemDescription
    ? NewListItemWithDescription
    : NewListItem;

  const renderTableFooter = () =>
    newListItem && (
      <NewListItemComponent
        value={getNewListItemName()}
        onTabKeyPress={() => handleTabKeyPress(getNewListItemName(), getNewListItemDescription())}
        onEnterKeyPress={(e) => {
          e?.preventDefault?.();
          handleEnterKeyPress(getNewListItemName(), getNewListItemDescription());
        }}
        onBlur={hideNewListItem}
        onChange={(value) => {
          setNewListItemName(value);
          clearEditableItemError();
        }}
        onDescriptionChange={setNewListItemDescription}
        description={getNewListItemDescription()}
        isIncorrectValue={!!editableItemError}
        errorMessage={editableItemError}
      />
    );

  const getColumns = (renderActions) =>
    [
      {
        title: "Name",
        dataIndex: "name",
        key: "name",
        ...(releaseListItemDescription ? { width: "25%" } : {}),
        className: "wrap-text",
        defaultSortOrder: "ascend",
        render: (_, rec) => {
          const hasVisibilityRules = !!visibilityRules?.length;
          return !expenseField?.connectorID && editableListItem === rec.ID ? (
            <EditableListItem
              key={rec.ID}
              isEditName={releaseListItemDescription}
              placeholder={rec.name}
              editedRule={{
                name: editedRule[rec.ID]?.name ?? rec.name,
              }}
              placeholderDescription={releaseListItemDescription ? rec.description : undefined}
              onBlur={resetEditableListItem}
              onTabKeyPress={releaseListItemDescription ? undefined : handleTabKeyPress}
              onEnterKeyPress={handleEnterKeyPress}
              onChange={(nameChange) => {
                clearEditableItemError();
                setEditedRule((curr) => {
                  return {
                    ...curr,
                    [rec.ID]: {
                      ...curr[rec.ID],
                      name: nameChange,
                    },
                  };
                });
              }}
              isIncorrectValue={!!editableItemError}
              errorMessage={editableItemError}
            />
          ) : (
            <StatusCellStyled
              key={rec.ID}
              isDeleted={rec.isDeleted}
              data-testid="field-value-list-item"
            >
              <EditableDivStyled
                tabIndex={0}
                role="button"
                onKeyPress={() => {
                  if (mode === "edit") {
                    setEditableListItem(rec.ID);
                  }
                }}
                onClick={() => {
                  if (mode === "edit") {
                    setEditableListItem(rec.ID);
                  }
                }}
              >
                {rec.name}
                {rec.name === defaultValue && <DefaultTag>Default</DefaultTag>}
              </EditableDivStyled>
              {connector && canManuallyTriggerSync && !rec.externalID && (
                <ConnectorWaring>Not from {connector.name}</ConnectorWaring>
              )}
              {!!rec.ruleIDs?.length && hasVisibilityRules && (
                <EyeButton
                  data-testid={`show-rules-${rec.ID}`}
                  type="button"
                  onClick={(event) => toggleShowingVisibilityRules(event, rec.ID)}
                >
                  <EyeIcon />
                </EyeButton>
              )}
            </StatusCellStyled>
          );
        },
      },
      releaseListItemDescription
        ? {
            title: "Description",
            dataIndex: "description",
            key: "description",
            width: "100%",
            className: "wrap-text",
            defaultSortOrder: "ascend",
            render: (_, rec) =>
              !expenseField?.connectorID && editableListItem === rec.ID ? (
                <EditableListItem
                  key={rec.ID}
                  isEditDescription
                  placeholder={rec.name}
                  editedRule={{
                    name: editedRule[rec.ID]?.name ?? rec.name,
                    description: editedRule[rec.ID]?.description ?? rec.description,
                  }}
                  placeholderDescription={rec.description}
                  onTabKeyPress={handleTabKeyPress}
                  onEnterKeyPress={handleEnterKeyPress}
                  onDescriptionChange={(descriptionChange) => {
                    clearEditableItemError();
                    setEditedRule((curr) => {
                      return {
                        ...curr,
                        [rec.ID]: {
                          ...curr[rec.ID],
                          description: descriptionChange,
                        },
                      };
                    });
                  }}
                  isIncorrectValue={!!editableItemError}
                  errorMessage={editableItemError}
                />
              ) : (
                <StatusCellStyled isDeleted={rec.isDeleted}>{rec.description}</StatusCellStyled>
              ),
          }
        : undefined,
      {
        title: "Status",
        dataIndex: "isDeleted",
        key: "status",
        width: "8%",
        className: "wrap-text",
        defaultSortOrder: "ascend",
        render: (_, rec) => (
          <StatusCellStyled isDeleted={rec.isDeleted} isStatusCol>
            {rec.isDeleted ? "Inactive" : "Active"}
          </StatusCellStyled>
        ),
      },
      {
        key: "actions",
        width: "4%",
        hideOnSmall: false,
        render: (_, rec) => renderActions(rec),
      },
    ].filter(Boolean);

  return (
    <>
      <SpanStyled>List Items</SpanStyled>
      {getConnectorName()}
      {renderSearch()}
      {expenseField?.name && (
        <CheckboxStyled
          defaultChecked={showDeleted}
          onChange={(e) => setShowDeletedFieldValues(e.target.checked)}
        >
          Show deactivated list items
        </CheckboxStyled>
      )}
      {actionsRef ? (
        ReactDOM.createPortal(
          <>
            {renderImportCSVComponent()}
            {getAddItemButton()}
          </>,
          actionsRef,
        )
      ) : (
        <>
          {getAddItemButton()}
          {renderImportCSVComponent()}
        </>
      )}
      {renderConnectorSyncStatus()}
      <VisibilityRules
        mode={mode}
        loading={
          loading ||
          manualImportLoadingState ||
          isGettingSourceTypes ||
          loadingConditionBuilderContext
        }
        context={context}
        getColumns={getColumns}
        listItems={listItems}
        itemField={expenseField}
        itemFields={expenseFields}
        deselectAll={deselectAll}
        newListItem={newListItem} // not required
        currencyCode={currencyCode}
        editableRule={editableRule}
        isRenderTable
        isExpenseType={false}
        selectedItems={selectedItems}
        getActionItems={getActionItems}
        handleEditRule={handleEditRule}
        expandedRowKeys={expandedRowKeys}
        showDialogByKey={showDialogByKey}
        setSelectedItems={setSelectedItems}
        selectedItemKeys={selectedItemKeys}
        paginationParams={paginationParams} // not required
        renderTableFooter={renderTableFooter} // not required
        setExpandedRowKeys={setExpandedRowKeys}
        getActiveListItems={getActiveListItems}
        editableFieldItems={editableFieldItems}
        closeRuleEditModal={closeRuleEditModal}
        unusedExpenseFields={unusedExpenseFields}
        isShowVisibilityRules
        selectedItemsWithRules={selectedItemsWithRules}
        getDeactivatedListItems={getDeactivatedListItems}
        handleAddVisibilityRule={handleAddVisibilityRule}
        closeAddAndReplaceRuleModal={closeAddAndReplaceRuleModal}
        toggleShowingVisibilityRules={toggleShowingVisibilityRules}
        closeRuleEditModalAfterDelete={closeRuleEditModalAfterDelete}
        onCompleteAddRulesToListItems={onCompleteAddRulesToListItems}
        setShowDeactivateConfirmDialog={setShowDeactivateConfirmDialog}
        handleReactivationSelectedItems={handleReactivationSelectedItems}
        visibilityRules={visibilityRules}
      />
      {renderDeactivateListItemConfirmModal()}
      <div ref={bottomRef} />
    </>
  );
};

ExpenseFieldsListItems.propTypes = {
  authUser: PropTypes.shape({
    organization: PropTypes.shape({
      currencyCode: PropTypes.string,
    }),
    toggles: PropTypes.arrayOf(PropTypes.string),
  }),
  defaultValue: PropTypes.string,
  expenseField: PropTypes.shape({
    ID: PropTypes.string,
    property: PropTypes.string,
    name: PropTypes.string,
    description: PropTypes.string,
    uiType: PropTypes.string,
    status: PropTypes.string,
    values: PropTypes.arrayOf(
      PropTypes.shape({
        ID: PropTypes.string,
        name: PropTypes.string,
        ruleIDs: PropTypes.arrayOf(PropTypes.string),
      }),
    ),
    visibilityRules: PropTypes.arrayOf(
      PropTypes.shape({
        ID: PropTypes.string,
        conditions: PropTypes.any,
        if: PropTypes.string,
      }),
    ),
    updatedDateTime: PropTypes.string,
    connectorID: PropTypes.string,
    connectorTypeCode: PropTypes.string,
    connectorDimension: PropTypes.string,
  }),
  onUpdateListItems: PropTypes.func,
  onSetDefaultValue: PropTypes.func,
  expenseFieldRefetch: PropTypes.func,
  mode: PropTypes.oneOf(["view", "edit"]),
};

export default withAuthUser(memo(ExpenseFieldsListItems));
