import { memo, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { get, isEmpty, isObject } from "lodash";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import MediaQuery from "react-responsive";
import { withRouter } from "react-router-dom";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { MQBreakPoints } from "../../../common/core-refactor/MQBreakPoints";
import { constructFilterQuery } from "../../../common/core-refactor/utils";
import { ExpenseBulkActionContext } from "../../../common/ExpenseBulkActionContext";
import { LockExpenseContext } from "../../../common/ExpenseLockProvider";
import useConnectedERPConnector from "../../../common/useConnectedERPConnector";
import useExpenseListSorting from "../../../common/useExpenseListSorting";
import usePersistentStorage, {
  KEY_ACTIONED_EXPENSE_ITEM,
  KEY_SELECTED_EXPENSE_ITEM,
} from "../../../common/usePersistentStorage";
import { userHasFeatures } from "../../../common/userHasFeatures";
import { EXPENSES_THUMBNAILS } from "../../../services/graphql/queries";
import { browserDetection } from "../../../utils";
import FeatureFlags from "../../../utils/featureFlags";
import ComponentError from "../../ComponentError";
import ExpensesBulkActionsBar from "../ExpenseBulkActionsBar";
import ExpenseBulkUnarchiveStatusLine from "../ExpenseBulkUnarchiveStatusLine";
import ExpenseReceiptModal from "../ExpenseReceiptModal";
import ExpenseReceiptPreview from "../ExpenseReceiptPreview";
import { useIsBulkActionsV2Enabled } from "../useExpenseBulkActions/useIsBulkActionsEnabled";
import { useExpenseColumn } from "./columns/ExpenseColumn";
import { ExpenseCheckbox } from "./ExpenseCheckbox";
import { ExpensesTable } from "./ExpensesTable";
import { GET_EXPENSES_TABLE, GET_EXPENSES_VIEW_TABLE } from "./ExpensesTableQueries";

const { MOBILE } = MQBreakPoints;
const isSafari = browserDetection() === "Safari";

const ExpensesTableContainer = ({
  currentPage,
  pageSize,
  onExpenseClick,
  onPageChanged,
  canSelectRows,
  queryFilter,
  priorityRole,
  searchFilter: { status, approvalStatus, statusOop, searchQuery },
  hideSyncCol,
  viewName,
  renderView,
  cachingKey,
  isVirtualized = true,
}) => {
  const { useOnBulkUpdateHandler } = useContext(ExpenseBulkActionContext);
  const { setLockedExpenseMap } = useContext(LockExpenseContext);
  const { toggles } = useContext(AuthUserContext);

  const smartReceiptViewerEnhancements = userHasFeatures(toggles, [
    FeatureFlags.SMART_RECEIPT_VIEWER_ENHANCEMENTS,
  ]);

  const isBulkActionsV2Enabled = useIsBulkActionsV2Enabled();
  const isBulkUnarchiveFeatureEnabled = userHasFeatures(toggles, [
    FeatureFlags.BULK_UNARCHIVE_EXPENSE,
  ]);

  const isBulkUnarchiveV2Enabled = userHasFeatures(toggles, [
    FeatureFlags.EXPENSE_BULK_UNARCHIVE_V2,
  ]);

  const [pendingUnarchive, setPendingUnarchive] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [expenseDataToDisplayReceipts, setExpenseDataDisplayReceipts] = useState(null);

  const handleReceiptPreviewClose = useCallback(() => {
    setExpenseDataDisplayReceipts(null);
  }, []);

  const { sort, sortChanged, sortString } = useExpenseListSorting({
    keySortValue: `${cachingKey}Sort`,
    onPageChanged: (newOffset, newPageNumber) => {
      onPageChanged?.({ currentPageNumber: newPageNumber, currentOffset: newOffset }, pageSize);
    },
  });

  // setSelectedExpenseIdx will be confused by ExpenseDetailsReviewPage
  const [, setSelectedExpenseIdx] = usePersistentStorage(KEY_SELECTED_EXPENSE_ITEM, null);
  // actionedItemPlacement is used to determine if handlePaginationClick should be triggered
  const [actionedItemPlacement, setActionedItemPlacement] = usePersistentStorage(
    KEY_ACTIONED_EXPENSE_ITEM,
    null,
  );

  const filter = useMemo(
    () =>
      constructFilterQuery({
        ...queryFilter,
        ...searchQuery,
      }),
    [searchQuery, queryFilter],
  );

  let queryName = GET_EXPENSES_VIEW_TABLE;
  const variables = {
    limit: pageSize,
    filter,
    offset: get(currentPage, "currentOffset", null),
    sort: sortString,
    viewName,
    status,
    statusOop,
    approvalStatus,
  };
  if (renderView === "myApprovals") {
    queryName = GET_EXPENSES_TABLE;
    variables.prioritizeRole = priorityRole;
    variables.viewName = undefined;
  }

  const {
    data = {},
    loading,
    error,
    refetch,
  } = useQuery(queryName, {
    variables,
    fetchPolicy: "cache-and-network",
  });

  const expenses = useMemo(() => data.expensesView ?? data.expenses, [data]);

  const expenseItems = useMemo(() => expenses?.items, [expenses]);

  // Update lock status in memory when expense items change
  useEffect(() => {
    if (!isBulkActionsV2Enabled || !expenseItems?.length) return;
    setLockedExpenseMap((prevLockedExpenseMap) => {
      const newLockedExpenseMap = new Map(prevLockedExpenseMap);
      expenseItems?.forEach((expense) => {
        if (!expense?.lockInfo?.isLocked) newLockedExpenseMap.delete(expense.ID);
      });
      return newLockedExpenseMap;
    });
  }, [expenseItems, isBulkActionsV2Enabled, setLockedExpenseMap]);

  // This effect updates selected rows when the expense items change to make sure
  // that selected rows in state are not stale
  useEffect(() => {
    if (!expenseItems?.length) return;
    const expenseMap = expenseItems.reduce((acc, expense) => {
      acc.set(expense.ID, expense);
      return acc;
    }, new Map());
    setSelectedRows((prevSelectedRows) =>
      prevSelectedRows.map((selectedRow) => expenseMap.get(selectedRow.ID)),
    );
  }, [expenseItems]);

  const searchQueryApprovers = useMemo(
    () => searchQuery?.approvers?.value,
    [searchQuery?.approvers?.value],
  );

  const selectedExpensesOnCurrentPage = selectedRowKeys.length
    ? expenseItems?.filter((expense) => selectedRowKeys.find((ID) => ID === expense.ID))
    : [];

  const hasSelectedExpensesOnOtherPages =
    selectedRowKeys?.length > selectedExpensesOnCurrentPage?.length;

  const showBulkUnarchiveStatusLine =
    !isBulkUnarchiveV2Enabled &&
    isBulkUnarchiveFeatureEnabled &&
    viewName === "fm-archived" &&
    selectedRowKeys.length > 0;

  const expensePagination = get(false, "expensesView.pagination", expenses?.pagination);
  const { currentPageNumber } = currentPage;
  const { previousOffset, offset } = expensePagination || {};

  const handlePaginationClick = useCallback(
    (newPage, newPageSize) => {
      setSelectedRows([]);
      setSelectedRowKeys([]);
      const nextOffset = offset;
      let cursor;
      let finalPage = newPage;
      let finalPageSize = newPageSize;
      // Page next
      if (newPage > currentPageNumber) {
        cursor = nextOffset;
      } else {
        cursor = newPage === 1 ? null : previousOffset;
      }
      if (newPageSize) {
        cursor = null;
        finalPage = 1;
      }
      if (onPageChanged && !newPageSize) {
        finalPageSize = pageSize;
      }
      onPageChanged?.({ currentPageNumber: finalPage, currentOffset: cursor }, finalPageSize);
      setSelectedExpenseIdx(null);
      setActionedItemPlacement(null);
    },
    [
      currentPageNumber,
      previousOffset,
      offset,
      onPageChanged,
      pageSize,
      setActionedItemPlacement,
      setSelectedExpenseIdx,
    ],
  );

  const { totalItems } = expenses?.pagination || {};
  const selectedRowKeysLength = selectedRowKeys?.length;

  useEffect(() => {
    // If the actioned expense is the only item in the last page, move the cursor to the prev page
    if (actionedItemPlacement === 0 && expenseItems?.length === 0) {
      handlePaginationClick(currentPageNumber > 1 ? currentPageNumber - 1 : 1);
    }
    if (
      selectedExpensesOnCurrentPage?.length === 0 &&
      selectedRowKeysLength > 0 &&
      totalItems - pageSize !== selectedRowKeysLength
    ) {
      setSelectedRowKeys([]);
      setSelectedRows([]);
    }
  }, [
    actionedItemPlacement,
    currentPageNumber,
    expenseItems?.length,
    handlePaginationClick,
    pageSize,
    selectedExpensesOnCurrentPage?.length,
    selectedRowKeysLength,
    totalItems,
  ]);

  const noExpenseData = !Array.isArray(expenseItems) || expenseItems?.length === 0;
  const {
    data: thumbnailsData = {},
    loading: loadingThumbnails,
    error: errorThumbnails,
  } = useQuery(EXPENSES_THUMBNAILS, {
    variables: {
      expenses: (expenseItems ?? []).map((expense) => ({
        expenseID: expense.ID,
        userID: expense.userID,
        getThumbnailAsData: true,
        getMapScreenshot:
          expense.isMileage && expense.fields?.mileage?.distanceMode === "Calculate by route",
      })),
    },
    fetchPolicy: "cache-and-network",
    skip: noExpenseData,
  });
  if (
    !errorThumbnails &&
    !loadingThumbnails &&
    Array.isArray(expenseItems) &&
    thumbnailsData?.expensesThumbnails
  ) {
    const thumbnails = JSON.parse(thumbnailsData?.expensesThumbnails);
    if (isObject(thumbnails) && !isEmpty(thumbnails)) {
      expenseItems.forEach((item) => {
        const thumbnail = thumbnails[item.ID];
        if (thumbnail) {
          // eslint-disable-next-line no-param-reassign
          item.thumbnailURI = thumbnail;
        }
      });
    }
  }
  const { connectedErpConnector } = useConnectedERPConnector();
  const expenseColumn = useExpenseColumn(renderView, searchQuery);

  const hideConfigurationButton = renderView !== "hub";

  useEffect(() => {
    setSelectedRowKeys([]);
    setSelectedRows([]);
  }, [status, searchQuery]);

  const clearRowSelection = () => {
    setSelectedRowKeys([]);
    setSelectedRows([]);
  };

  const onCompleted = useCallback(
    (result) => {
      const expensesViewItems = data?.expensesView?.items ?? expenses?.items ?? [];
      const expensesViewPages =
        data?.expensesView?.pagination?.pages ?? expenses?.pagination?.pages ?? 0;
      const { currentPageNumber: currentPageNum } = currentPage;
      if (
        selectedRows.length === expensesViewItems.length &&
        expensesViewPages === currentPageNum
      ) {
        handlePaginationClick(currentPageNum > 1 ? currentPageNum - 1 : 1);
      }

      const expenseIdArray = result.map((e) => e.ID);
      const resultIdSet = new Set(expenseIdArray);
      const rowsWithErrors = expenseItems.filter((expense) => resultIdSet.has(expense.ID));

      setSelectedRows(rowsWithErrors);
      setSelectedRowKeys(expenseIdArray);
    },
    [
      currentPage,
      data?.expensesView?.items,
      data?.expensesView?.pagination?.pages,
      expenseItems,
      expenses?.items,
      expenses?.pagination?.pages,
      handlePaginationClick,
      selectedRows.length,
    ],
  );

  useOnBulkUpdateHandler({
    key: "expensesView",
    onUpdate: { id: "expensesView", action: refetch },
    onError: onCompleted,
  });

  const setTableSelection = useCallback((newSelectedRowKeys, newSelectedRows) => {
    setSelectedRowKeys(newSelectedRowKeys);
    setSelectedRows(newSelectedRows);
  }, []);

  const renderRowSelection = useMemo(
    () => ({
      selectedRowKeys,
      columnWidth: 0.3,
      onChange: (newSelectedKeys, newSelectedRows) => {
        setTableSelection(newSelectedKeys, newSelectedRows);
      },
      onSelectAll: () => {
        // This is handled by the table component, but we ensure accessibility
      },
      renderCell: (checked, record) => (
        <ExpenseCheckbox
          checked={checked}
          record={record}
          setSelectedRowKeys={setSelectedRowKeys}
          setSelectedRows={setSelectedRows}
        />
      ),
      getCheckboxProps: (record) => {
        if (!record) {
          return {
            "aria-label": "Select all expenses",
          };
        }
        const merchantName = record.merchant?.name || "";
        const date = record.postedDateTime || record.dateTime || "";
        const label = `Select expense ${merchantName} ${date}`.trim();
        return {
          "aria-label": label,
        };
      },
    }),
    [selectedRowKeys, setTableSelection],
  );

  const onRowProps = useCallback(
    (rec, placement) => ({
      onClick: () => {
        setSelectedExpenseIdx(placement);
        onExpenseClick(rec.ID);
      },
      "data-row-key": rec.ID,
    }),
    [onExpenseClick, setSelectedExpenseIdx],
  );

  if (error) return <ComponentError size="large" />;

  const connectedErpConnectorName = get(connectedErpConnector, "shortName", "the ERP");

  return (
    // eslint-disable-next-line react/jsx-props-no-spreading
    <MediaQuery {...MOBILE}>
      {(isMobile) => {
        const showBulkActions = selectedRowKeys.length > 0 && !isMobile;
        return (
          <>
            {showBulkUnarchiveStatusLine && (
              <ExpenseBulkUnarchiveStatusLine
                selectedRows={selectedRows}
                pageSize={pageSize}
                filter={filter}
                totalItems={totalItems}
                setSelectedRowKeys={setSelectedRowKeys}
                setSelectedRows={setSelectedRows}
                selectedRowKeys={selectedRowKeys}
                selectedExpensesOnCurrentPage={selectedExpensesOnCurrentPage}
                pendingUnarchive={pendingUnarchive}
              />
            )}
            <ExpensesTable
              key={renderView + viewName}
              expenses={expenseItems}
              loading={loading}
              isMobile={isMobile}
              handlePaginationClick={handlePaginationClick}
              setExpenseDataDisplayReceipts={setExpenseDataDisplayReceipts}
              connectedErpConnector={connectedErpConnectorName}
              expenseColumn={expenseColumn}
              hideConfigurationButton={hideConfigurationButton}
              currentPageNumber={currentPageNumber}
              canSelectRows={canSelectRows}
              sortChanged={sortChanged}
              sortDirection={sort.sortDirection}
              totalItems={totalItems}
              searchQueryApprovers={searchQueryApprovers}
              renderRowSelection={renderRowSelection}
              sortFieldId={sort.sortFieldId}
              pageSize={pageSize}
              hideSyncCol={hideSyncCol}
              viewName={viewName}
              renderView={renderView}
              onRow={onExpenseClick ? onRowProps : null}
              isVirtualized={isVirtualized && !isSafari}
            />
            {showBulkActions && (
              <ExpensesBulkActionsBar
                clearRowSelection={clearRowSelection}
                expenses={selectedRows}
                isBulkUnarchiveV2Enabled={isBulkUnarchiveV2Enabled}
                renderView={renderView}
                hasSelectedExpensesOnOtherPages={hasSelectedExpensesOnOtherPages}
                selectedRowKeys={selectedRowKeys}
                selectedExpensesOnCurrentPage={selectedExpensesOnCurrentPage}
                onCompleted={onCompleted}
                priorityRole={priorityRole}
                pendingUnarchive={pendingUnarchive}
                setPendingUnarchive={setPendingUnarchive}
              />
            )}
            {expenseDataToDisplayReceipts && !smartReceiptViewerEnhancements && (
              <ExpenseReceiptModal
                expenseData={expenseDataToDisplayReceipts}
                onClose={() => {
                  setExpenseDataDisplayReceipts(null);
                }}
              />
            )}
            {expenseDataToDisplayReceipts && smartReceiptViewerEnhancements && (
              <ExpenseReceiptPreview
                expense={expenseDataToDisplayReceipts}
                onClose={handleReceiptPreviewClose}
              />
            )}
          </>
        );
      }}
    </MediaQuery>
  );
};
ExpensesTableContainer.propTypes = {
  currentPage: PropTypes.shape({
    currentPageNumber: PropTypes.number,
    currentOffset: PropTypes.string,
  }),
  pageSize: PropTypes.number,
  onExpenseClick: PropTypes.func,
  onPageChanged: PropTypes.func,
  canSelectRows: PropTypes.bool,
  queryFilter: PropTypes.object,
  priorityRole: PropTypes.string,
  searchFilter: PropTypes.shape({
    approvalStatus: PropTypes.string,
    status: PropTypes.string,
    statusOop: PropTypes.string,
    searchQuery: PropTypes.object,
  }),
  hideSyncCol: PropTypes.bool,
  viewName: PropTypes.string,
  renderView: PropTypes.string,
  cachingKey: PropTypes.string,
  isVirtualized: PropTypes.bool,
};
ExpensesTableContainer.defaultProps = {
  queryFilter: {},
  canSelectRows: true,
  currentPage: {
    currentPageNumber: 1,
    currentOffset: null,
  },
  hideSyncCol: true,
};

export default withRouter(memo(ExpensesTableContainer));
