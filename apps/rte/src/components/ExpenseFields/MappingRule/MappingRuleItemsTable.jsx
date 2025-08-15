import { useCallback, useMemo, useState } from "react";
import { isArray, isEmpty, isNull, isUndefined } from "lodash";
import PropTypes from "prop-types";
import { useLazyQuery, useMutation } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { Button, Modal, Notifier, Skeleton, Tooltip } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useFieldMappingRule from "../../../common/useFieldMappingRule";
import useFieldMappingRuleItems from "../../../common/useFieldMappingRuleItems";
import { useImportCSV } from "../../../common/useImportCSV";
import { IMPORT_MAPPING_RULES_CSV, PAGE_SIZE_OPTIONS } from "../../../services/graphql/queries";
import API from "../../../services/rest/api";
import { fileDownloadFromURL } from "../../../utils";
import { AMOUNT_ACTION_OPTIONS } from "../../../utils/constants";
import DataSelector from "../../DataSelector";
import skeletonProps from "../../Forms/skeleton";
import ImportCSVModal from "../../ImportCSV/ImportCSVDialog";
import Table from "../../Table";
import useSelectedRows from "../../Table/useSelectedRows";
import BulkSetMappingRuleItemsModal from "./BulkSetMappingRuleItemsModal";
import DeleteAction from "./DeleteAction";
import EditableConditionHeader from "./EditableConditionHeader";
import EditableRuleCondition from "./EditableRuleCondition";
import EditableRuleSet from "./EditableRuleSet";
import ValidationErrorMessages from "./ValidationErrorMessages";

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const StubFooter = styled.div`
  height: 2.5rem;
`;

const TableContainerStyled = styled.div`
  margin-bottom: 30px;
  position: relative;

  && {
    .wrap-action-bar {
      z-index: 12 !important;
      padding-left: 17rem !important;
    }
  }

  & button#import-csv-btn {
    float: none;
    margin-bottom: 1rem;
    position: absolute;
    right: 0;
    top: -3.5rem;

    ${media.lessThan("small")`
    position: static;
    display: block;
    margin-bottom: 0.5rem;
  `};
  }
`;

const MappingTable = styled(Table)`
  .ant-table-fixed-left,
  .ant-table-fixed-right {
    z-index: 1;
  }

  .ant-table-fixed-left .ant-table-body-inner {
    padding-right: unset !important;
  }

  .ant-table-scroll table .ant-table-fixed-columns-in-body:not([colspan]) {
    visibility: visible !important;

    & > span,
    & > div {
      visibility: hidden !important;
    }
  }

  .ant-table-header-column {
    width: 100%;
  }

  .wrap-status-icon {
    padding: 0 !important;
  }

  &.has-errors {
    .ant-table-selection-column {
      padding-right: 0 !important;
    }
  }

  .ant-table-tbody > tr.ant-table-row-level-1:hover > td {
    background: unset;
  }

  &.empty-table tr.ant-table-row {
    display: none !important;
  }

  .ant-select {
    color: ${Colors.monumental} !important;
  }

  & .ant-table-tbody > tr.ant-table-row > td {
    text-transform: capitalize !important;
  }

  &
    .ant-table-tbody
    > tr.ant-table-row-hover:not(.ant-table-expanded-row, .ant-table-row-selected)
    > td {
    background: ${Colors.bg_gray} !important;
  }
`;

const MappingFieldSelectorStyled = styled(DataSelector)`
  max-width: 18.75rem !important;
  width: 100% !important;
  font-weight: lighter !important;
  text-transform: none !important;

  .ant-select-selection {
    border: 0 !important;
  }

  .ant-select-selection__placeholder {
    color: #166fbd !important;
  }
`;

const AddColumnButton = styled(Button)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    border: 0 !important;
    color: #166fbd !important;
  }
`;

const SetColumnHeaderStyled = styled.span`
  text-transform: none;
  font-size: 1rem;
  font-weight: 400;
  color: ${Colors.monumental};
`;

const AddRowButton = styled(Button)`
  margin: 10px 0;

  &.absolute {
    margin: 0;
    position: absolute;
    z-index: 3;
  }
`;

const DownloadListItemsButton = styled(Button)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    border: 0 !important;
    color: #166fbd !important;
    padding: 0;
  }

  :disabled {
    border: 0 !important;
    background-color: white;
  }
`;

const EmptyRowStyled = styled.div`
  color: ${Colors.placeholder_gray};
  display: flex;
  justify-content: center;
  margin: 10px 0;
`;

const DIALOG_KEY = {
  DeleteMappingRuleItems: "deleteMappingRuleItems",
  SetMappingRuleItems: "setMappingRuleItems",
};

const MappingRuleItemsTable = ({ expenseField, setChangeRuleProgress, setNeedPageRefresh }) => {
  const { query } = expenseField.valuesQuery ?? {};
  const [refetchFieldValues] = useLazyQuery(query, {
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
  });

  const {
    loading: ruleLoading,
    updating: ruleUpdating,
    unusedExpenseFields,
    columnExpenseFields,
    expenseFieldsMap,
    changeColumnField,
    deleteColumnField,
    refetchRuleCtx,
  } = useFieldMappingRule(expenseField);

  const {
    loading: ruleItemsLoading,
    updating: ruleItemsUpdating,
    ruleItemCreating,
    ruleItemsDeleting,
    ruleFillingIn,
    ruleItems,
    createRuleItem,
    updateRuleItem,
    updateSetMappingRuleItems,
    deleteRuleItems,
    paginationParams,
    currentPageNumber,
    pageSize,
    onShowSizeChange,
    refetchMappingRuleItems,
    totalMappingRuleItems,
  } = useFieldMappingRuleItems(expenseField);
  const [{ selectedItems, selectedItemKeys }, setSelectedItems] = useSelectedRows([]);

  const deselectAll = useCallback(() => {
    setSelectedItems([]);
  }, [setSelectedItems]);

  const newRow = useMemo(
    () => ({
      ID: "new-rule-item",
      conditions: {},
      set: {},
      validationErrors: null,
    }),
    [],
  );

  const newColumn = useMemo(
    () => ({
      property: "",
      name: "Select mapping field",
    }),
    [],
  );

  const [useNewColumnField, setUseNewColumnField] = useState({
    isVisible: false,
    defaultOpen: false,
  });
  const [newRowCreated, setNewRowCreated] = useState(false);
  const [showDialogByKey, setShowDialogByKey] = useState(null);
  const [validationError, setValidationError] = useState(null);
  const [downloadErrorData] = useState({ error: null });

  const setImportDownloadErrorData = (errorData) => {
    downloadErrorData.error = errorData;
  };

  const closeBulkActionModal = useCallback(() => {
    setShowDialogByKey(null);
  }, []);

  // transform expense fields used for columns to the format { kel, label }
  const conditionColumns = useMemo(
    () =>
      isArray(columnExpenseFields)
        ? columnExpenseFields.map(({ property, name }) => ({
            property,
            name: `If ${name}`,
          }))
        : [],
    [columnExpenseFields],
  );

  const hasRuleItemsError = useMemo(
    () => ruleItems?.some((item) => item.validationErrors?.length),
    [ruleItems],
  );

  // show column for new column selection if there are no existing columns
  useMemo(() => {
    if (
      isArray(columnExpenseFields) &&
      !columnExpenseFields.length &&
      !useNewColumnField.isVisible
    ) {
      setUseNewColumnField({ isVisible: true, defaultOpen: false });
    }
  }, [columnExpenseFields, useNewColumnField]);

  const handleAddColumn = () => {
    setUseNewColumnField({ isVisible: true, defaultOpen: true });
  };

  const handleMapping = useCallback(
    async (changes) => {
      try {
        if (isEmpty(changes)) {
          Notifier.notification({
            type: "error",
            message: "Update rule items",
            description: "Need to select item.",
          });
        } else {
          const updatedSetMapping = {};
          updatedSetMapping[expenseField.property] = {
            ID: changes.key,
            name: changes.label,
          };

          await updateSetMappingRuleItems(updatedSetMapping, selectedItemKeys);
          Notifier.notification({
            type: "success",
            message: "Update rule items",
            description: "Mapping rules updated successfully.",
          });
          closeBulkActionModal();
          deselectAll();
        }
      } catch {
        Notifier.notification({
          type: "error",
          message: "Update rule items",
          description: "Failed to update rule items. Please try again.",
        });
      }
    },
    [
      closeBulkActionModal,
      deselectAll,
      selectedItemKeys,
      updateSetMappingRuleItems,
      expenseField.property,
    ],
  );

  const createOrUpdateRule = useCallback(
    async (ruleItem) => {
      if (setChangeRuleProgress) setChangeRuleProgress(true);
      await (ruleItems.length ? updateRuleItem(ruleItem) : createRuleItem(ruleItem));
      if (setChangeRuleProgress) setChangeRuleProgress(false);
    },
    [ruleItems, createRuleItem, updateRuleItem, setChangeRuleProgress],
  );

  const createEmptyRuleItem = useMemo(
    () => async () => {
      try {
        setNewRowCreated(true);
        await createRuleItem(newRow);
      } catch {
        Notifier.notification({
          type: "error",
          message: "Create rule item",
          description: `Failed to create rule item. Please try again.`,
        });
      }
    },
    [createRuleItem, newRow],
  );

  // set data for columns
  const columnData = useMemo(() => {
    const handleColumnChange = async (fieldProperty, columnIndex) => {
      try {
        await changeColumnField(columnIndex, fieldProperty);
        if (useNewColumnField.isVisible && +columnIndex === conditionColumns.length) {
          setUseNewColumnField({ isVisible: false });
        }
        if (isArray(ruleItems) && !ruleItems.length) await createEmptyRuleItem();
      } catch {
        Notifier.notification({
          type: "error",
          message: "Update rule",
          description: `Failed to update rule column. Please try again.`,
        });
      }
    };

    const handleColumnDelete = async (columnIndex) => {
      try {
        await deleteColumnField(columnIndex);
        if (useNewColumnField.isVisible && +columnIndex === conditionColumns.length) {
          setUseNewColumnField({ isVisible: false });
        }
      } catch {
        Notifier.notification({
          type: "error",
          message: "Update rule",
          description: `Failed to update rule column. Please try again.`,
        });
      }
    };

    const handleRuleItemConditionChanged = async (ruleItem, columnFieldProperty, changes) => {
      const updatedRuleItem = { ...ruleItem };
      if (isEmpty(updatedRuleItem.conditions)) {
        updatedRuleItem.conditions = {};
      }
      if (isNull(changes)) {
        updatedRuleItem.conditions[columnFieldProperty] = null;
      } else if (isUndefined(changes)) {
        delete updatedRuleItem.conditions[columnFieldProperty];
      } else if (isArray(changes)) {
        const newValues = changes.map(({ key, label }) => ({
          ID: key,
          name: label,
        }));
        updatedRuleItem.conditions[columnFieldProperty] = newValues;
      }
      try {
        await createOrUpdateRule(updatedRuleItem);
      } catch {
        Notifier.notification({
          type: "error",
          message: "Update rule item",
          description: `Failed to update rule item. Please try again.`,
        });
      }
    };

    const handleRuleItemSetChanged = async (ruleItem, changes) => {
      const updatedRuleItem = { ...ruleItem };
      if (isEmpty(updatedRuleItem.set)) {
        updatedRuleItem.set = {};
      }

      if (!isEmpty(changes)) {
        const newValue = {
          ID: changes.key,
          name: changes.label,
        };
        updatedRuleItem.set[expenseField.property] = newValue;
      }
      try {
        await createOrUpdateRule(updatedRuleItem);
      } catch {
        Notifier.notification({
          type: "error",
          message: "Update rule item",
          description: `Failed to update rule item. Please try again.`,
        });
      }
    };

    const handleDeleteRow = async (row) => {
      try {
        await deleteRuleItems([row]);
        if (selectedItemKeys.includes(row.ID)) {
          setSelectedItems(selectedItems.filter((item) => item.ID !== row.ID));
        }

        Notifier.notification({
          type: "success",
          message: "Delete mapping rule",
          description: "Mapping rule deleted successfully.",
        });
      } catch {
        Notifier.notification({
          type: "error",
          message: "Delete rule item",
          description: `Failed to delete rule item. Please try again.`,
        });
      }
    };

    const columns = conditionColumns.map((column, columnIndex) => ({
      title: () => (
        <Tooltip title="Select a mapping field to start building conditions">
          <EditableConditionHeader
            notFoundContent="No mapping field found"
            onChange={(selectedField) => handleColumnChange(selectedField, columnIndex)}
            onDelete={() => handleColumnDelete(columnIndex)}
            changeOnSelect
            selectedField={column}
            loading={ruleUpdating}
            showDeleteAction={isArray(conditionColumns) && !!conditionColumns.length}
            fields={unusedExpenseFields}
          />
        </Tooltip>
      ),
      fixed: columnIndex === 0 ? "left" : null,
      width: 300,
      dataIndex: columnIndex,
      key: `${columnIndex}-${column.property}`,
      render: (text, row, index) => {
        if (!column.property) return null;
        const cellExpenseField = expenseFieldsMap[column.property];
        const conditionValues = row.conditions[column.property];
        const isPrimaryColumn = columnIndex === 0;
        const isFirstRow = index === 0;
        const defaultEditMode = isPrimaryColumn && isFirstRow && newRowCreated;
        const restProps =
          column.property === "amount" ? { children: AMOUNT_ACTION_OPTIONS } : { children: [] };
        return (
          <EditableRuleCondition
            key={column.property}
            id={column.property}
            expenseField={cellExpenseField}
            defaultEditMode={defaultEditMode}
            defaultOpen={!isPrimaryColumn || !isFirstRow}
            onChange={(selectedOptions) =>
              handleRuleItemConditionChanged(row, column.property, selectedOptions)
            }
            onBlur={() => setNewRowCreated(false)}
            label={column.name}
            value={conditionValues}
            {...restProps}
          />
        );
      },
    }));
    // add button for adding new columns
    columns.push(
      {
        title: () => {
          if (useNewColumnField.isVisible) {
            return (
              <MappingFieldSelectorStyled
                notFoundContent="No mapping field found"
                onChange={(selectedField) =>
                  handleColumnChange(selectedField, conditionColumns.length)
                }
                optionKey="property"
                optionValue="name"
                value={newColumn}
                defaultOpen={useNewColumnField.defaultOpen}
                loading={ruleUpdating}
              >
                {unusedExpenseFields}
              </MappingFieldSelectorStyled>
            );
          }
          if (unusedExpenseFields.length) {
            const buttonTitle = "Add column";
            return (
              <AddColumnButton icon="plus" onClick={handleAddColumn}>
                {buttonTitle}
              </AddColumnButton>
            );
          }
          return null;
        },
        dataIndex: "na",
        key: "na",
      },
      {
        title: () => <SetColumnHeaderStyled>{`Set ${expenseField.name} to`}</SetColumnHeaderStyled>,
        align: "left",
        fixed: "right",
        minWidth: 200,
        width: 200,
        dataIndex: "set",
        key: "set",
        render: (text, row) => {
          if (isArray(conditionColumns) && conditionColumns.length) {
            const valueForCurrentExpenseField = row.set[expenseField.property];
            return (
              <EditableRuleSet
                key={`set-${row.ID}`}
                id="set"
                onChange={(selectedOption) => handleRuleItemSetChanged(row, selectedOption)}
                label={expenseField.name}
                value={valueForCurrentExpenseField}
                {...expenseField?.valuesQuery}
              />
            );
          }
          return null;
        },
      },
      {
        key: "delete-action",
        fixed: "right",
        width: "4%",
        render: (text, row) => {
          // if there is only one row and it's empty - don't show 'delete' action
          if (
            isArray(ruleItems) &&
            ruleItems.length === 1 &&
            isEmpty(row.conditions) &&
            isEmpty(row.set)
          ) {
            return null;
          }
          // otherwise show 'delete' action
          return <DeleteAction loading={ruleItemsDeleting} onDelete={() => handleDeleteRow(row)} />;
        },
      },
    );

    if (hasRuleItemsError) {
      columns.unshift({
        fixed: "left",
        key: "validationErrors",
        width: 18,
        dataIndex: "validationErrors",
        className: "wrap-status-icon",
        render: (text, row) => <ValidationErrorMessages errors={row.validationErrors} />,
      });
    }
    return columns;
  }, [
    hasRuleItemsError,
    expenseField,
    conditionColumns,
    unusedExpenseFields,
    useNewColumnField,
    newColumn,
    expenseFieldsMap,
    ruleItems,
    newRowCreated,
    ruleUpdating,
    ruleItemsDeleting,
    changeColumnField,
    deleteColumnField,
    deleteRuleItems,
    createEmptyRuleItem,
    createOrUpdateRule,
  ]);

  const handleDeleteMappingRuleItems = () => {
    setShowDialogByKey(DIALOG_KEY.DeleteMappingRuleItems);
  };

  const handleSetMappingRuleItems = () => {
    setShowDialogByKey(DIALOG_KEY.SetMappingRuleItems);
  };

  const handleDeleteRows = useCallback(async () => {
    try {
      await deleteRuleItems(selectedItems);
      Notifier.notification({
        type: "success",
        message: "Delete mapping rules",
        description: "Mapping rules deleted successfully.",
      });
      closeBulkActionModal();
      deselectAll();
    } catch {
      Notifier.notification({
        type: "error",
        message: "Delete mapping rules",
        description: `Failed to delete mapping rules. Please try again.`,
      });
    }
  }, [closeBulkActionModal, deleteRuleItems, deselectAll, selectedItems]);

  const renderBulkActions = () => (
    <>
      <Button
        id="set-mapping-rule-items"
        key="set-mapping-rule-items"
        data-testid="set-mapping-rule-items"
        type="tertiary"
        size="large"
        onClick={handleSetMappingRuleItems}
      >
        Set {expenseField.name}
      </Button>
      <Button
        ghost
        id="delete-bulk-mapping-rule-items"
        key="delete-bulk-mapping-rule-items"
        data-testid="delete-bulk-mapping-rule-items"
        type="danger"
        size="large"
        onClick={handleDeleteMappingRuleItems}
      >
        Delete rows
      </Button>
    </>
  );

  const renderDeleteMappingRuleItemsModal = () => (
    <Modal
      visible={showDialogByKey === DIALOG_KEY.DeleteMappingRuleItems}
      title="Delete mapping rules for list values"
      okText="Delete rules"
      onOk={handleDeleteRows}
      okButtonProps={{
        type: "danger",
        loading: ruleItemsUpdating,
        "data-testid": "confirm-delete-rule-btn",
      }}
      onCancel={closeBulkActionModal}
      cancelButtonProps={{ type: "cancel" }}
    >
      Are you sure you want to remove all mapping rule items for selected list values? You cannot
      undo this action.
    </Modal>
  );

  const renderSetMappingRuleItemsModal = () => (
    <BulkSetMappingRuleItemsModal
      isVisible={showDialogByKey === DIALOG_KEY.SetMappingRuleItems}
      loading={ruleItemsUpdating}
      closeModal={closeBulkActionModal}
      onOk={handleMapping}
      expenseFieldName={expenseField.name}
      valuesQuery={{ ...expenseField?.valuesQuery }}
    />
  );

  const tableClassNames = useMemo(() => {
    let classNames = "";
    if (useNewColumnField.isVisible && isEmpty(columnExpenseFields)) {
      classNames += "empty-table";
    }
    if (hasRuleItemsError) {
      classNames += "has-errors";
    }
    return classNames.trim();
  }, [columnExpenseFields, hasRuleItemsError, useNewColumnField.isVisible]);

  const {
    setShowImportModal,
    setManualImportLoadingState,
    setImportError,
    bucketInfo,
    deactivateExistingItems,
    manualImportLoadingState,
    importError,
    showImportModal,
    setBucketInfo,
    setDeactivateItemsCheckbox,
  } = useImportCSV();

  const errorImportDownloadButton = (URI) => (
    <DownloadListItemsButton icon="file-text" onClick={() => fileDownloadFromURL(URI)}>
      Download the error file
    </DownloadListItemsButton>
  );

  const errorImportNotifier = (URI) => {
    Notifier.notification({
      type: "success",
      message: `Import successful`,
      description: "*Some non-critical issues were found. Download the error file for details.",
      btn: errorImportDownloadButton(URI),
    });
  };

  const [importMappingRules, { loading: isLoadingMappingRules }] = useMutation(
    IMPORT_MAPPING_RULES_CSV,
    {
      onCompleted: async (res) => {
        setManualImportLoadingState(true);
        setImportDownloadErrorData(null);
        await API.checkJobStatus({
          jobID: res?.importMappingRules?.ID,
          onSuccess: async () => {
            setImportError(null);
            await refetchRuleCtx();
            await refetchMappingRuleItems();
            refetchFieldValues({
              variables: {
                fieldID: expenseField?.ID,
                showHidden: true,
              },
            });
            setManualImportLoadingState(false);
            setNeedPageRefresh(true);
            setDeactivateItemsCheckbox(false);
            setValidationError(null);
            setShowImportModal(false);
            if (downloadErrorData.error?.downloadURI) {
              errorImportNotifier(downloadErrorData.error.downloadURI);
            } else {
              Notifier.notification({
                type: "success",
                message: `Import successful`,
                description: `Mapping rules have been processed.`,
              });
            }
          },
          onError: async (error) => {
            setImportError(error);
            setManualImportLoadingState(false);
            if (downloadErrorData.error?.downloadURI) {
              setShowImportModal(false);
              errorImportNotifier(downloadErrorData.error.downloadURI);
              await refetchRuleCtx();
              await refetchMappingRuleItems();
              refetchFieldValues({
                variables: {
                  fieldID: expenseField?.ID,
                  showHidden: true,
                },
              });
            }
          },
          setValidationError: (err) => {
            setImportDownloadErrorData(err);
          },
        });
      },
    },
  );

  const onImportCSV = async () => {
    try {
      await importMappingRules({
        variables: {
          ruleID: expenseField?.mappingRuleID,
          fileName: bucketInfo?.fileID,
          deactivateExistingItems,
        },
      });
    } catch (err) {
      API.logError(API.LogLevel.error, {
        message: "GraphQL error in importMappingRules mutation",
        details: {
          error: err,
          ruleID: expenseField?.mappingRuleID,
        },
      });
    }
  };

  const getImportCSVComponent = () =>
    expenseField?.name ? (
      <div className="float-right">
        <ImportCSVModal
          uploading={(data) =>
            API.uploadMappingRulesFile({
              ...data,
              ruleID: expenseField?.mappingRuleID,
              setValidationError,
            })
          }
          downloadAction={() => API.exportMappingRules(expenseField.mappingRuleID)}
          isDownloadEnabled={!!columnExpenseFields?.length}
          isLoading={isLoadingMappingRules || manualImportLoadingState}
          importError={importError}
          setImportError={setImportError}
          importAction={onImportCSV}
          showImportModal={showImportModal}
          setShowImportModal={setShowImportModal}
          setBucketInfo={setBucketInfo}
          deactivateExistingItems={deactivateExistingItems}
          setDeactivateItemsCheckbox={setDeactivateItemsCheckbox}
          setManualImportLoadingState={setManualImportLoadingState}
          fieldName={expenseField.name}
          validationError={validationError}
          setValidationError={setValidationError}
        />
      </div>
    ) : null;
  return (
    <SkeletonStyled
      loading={ruleLoading || ruleItemsLoading || ruleFillingIn}
      active
      paragraph={skeletonProps}
    >
      <TableContainerStyled data-testid="mapping-table-wrapper">
        {getImportCSVComponent()}
        {isEmpty(columnExpenseFields) ? null : (
          <AddRowButton
            icon={ruleItemCreating ? "loading" : "plus"}
            disabled={ruleItemsLoading || ruleItemsUpdating}
            onClick={createEmptyRuleItem}
            className={ruleItems?.length ? "absolute" : null}
          >
            Add Row
          </AddRowButton>
        )}
        <MappingTable
          loading={ruleLoading || ruleItemsLoading}
          rowKey="ID"
          className={tableClassNames}
          dataSource={ruleItems?.length ? ruleItems : null}
          columns={columnData}
          scroll={{ x: true }}
          rowSelection={{
            selectedRowKeys: selectedItemKeys,
            selectedItems,
            onChange: (keys, items) => {
              setSelectedItems(items);
            },
            onReset: deselectAll,
          }}
          multiselectParams={{
            renderActions: renderBulkActions,
            selectedLabelSingular: "item selected",
            selectedLabelPlural: "items selected",
            onDeselectAll: deselectAll,
          }}
          pagination={{
            pageSize,
            current: currentPageNumber,
            position: "both",
            showSizeChanger: true,
            hideOnSinglePage: false,
            showTotal: (total, range) => `${range[0]}-${range[1]} of ${total}`,
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            onShowSizeChange,
            total: totalMappingRuleItems,
          }}
          paginationParams={paginationParams}
        />
        {useNewColumnField.isVisible && isEmpty(columnExpenseFields) ? (
          <EmptyRowStyled>
            Select a mapping field to start building your mapping table
          </EmptyRowStyled>
        ) : null}
      </TableContainerStyled>
      <StubFooter />
      {renderDeleteMappingRuleItemsModal()}
      {renderSetMappingRuleItemsModal()}
    </SkeletonStyled>
  );
};

MappingRuleItemsTable.propTypes = {
  expenseField: PropTypes.shape({
    ID: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    property: PropTypes.string.isRequired,
    defaultValue: PropTypes.object,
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
  setChangeRuleProgress: PropTypes.func,
  setNeedPageRefresh: PropTypes.func,
};

export default MappingRuleItemsTable;
