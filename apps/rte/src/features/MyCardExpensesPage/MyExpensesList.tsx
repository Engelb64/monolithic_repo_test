import { useCallback, useContext, useMemo, useState } from "react";
import type { ColumnProps } from "antd/lib/table";
import { isEmpty } from "lodash";
import { useQuery } from "react-apollo";
import { useMediaQuery } from "react-responsive";
import { useRouteMatch } from "react-router-dom";

import { Spin } from "@core/ui-legacy";

import EmptyStateImage from "../../assets/imgs/expenses_empty_state.svg?react";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { SortDirectionType, SorterDirectionType } from "../../common/types";
import useExpenseListSorting from "../../common/useExpenseListSorting";
import useExpensePageSize from "../../common/useExpensePageSize";
import { MY_EXPENSES_PAGE_SORT_VALUE } from "../../common/usePersistentStorage";
import { userHasFeatures } from "../../common/userHasFeatures";
import ComponentError from "../../components/ComponentError";
import ExpenseReceiptModal from "../../components/Expenses/ExpenseReceiptModal";
import ExpenseReceiptPreview from "../../components/Expenses/ExpenseReceiptPreview";
import { GET_MY_EXPENSES } from "../../services/graphql/queries";
import { featureFlags } from "../../utils/featureFlags";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from "./constants";
import useMyExpenseColumns from "./hooks/useMyExpenseColumns";
import { TableStyled } from "./MyCardExpensesPage-styled";
import MyExpensesTabs from "./MyExpensesStatusFilter/MyExpensesTabs";
import type { MyExpensesListProps } from "./types";

const { MOBILE } = MQBreakPoints;

const MyExpensesList = ({
  filter,
  filterQuery,
  delegateOf,
  onExpenseSelected,
  orgDwollaCustomerData,
  currentPage,
  onPageChange,
  virtualMultiCardEnabled,
  onTabChange,
  activeTab,
}: MyExpensesListProps) => {
  const isMobile = useMediaQuery({ query: MOBILE.query });
  const match = useRouteMatch();

  const { toggles } = useContext(AuthUserContext);
  const smartReceiptViewerEnhancements = userHasFeatures(toggles, [
    featureFlags.SMART_RECEIPT_VIEWER_ENHANCEMENTS,
  ]);

  const { getTabPageSize, setTabPageSize } = useExpensePageSize(match.path, DEFAULT_PAGE_SIZE);

  const pageSize = getTabPageSize(activeTab);

  const { sort, sortChanged, sortString } = useExpenseListSorting({
    keySortValue: MY_EXPENSES_PAGE_SORT_VALUE,
    onPageChanged: (newOffset, newPageNumber) => {
      onPageChange({ pageNumber: newPageNumber, offset: newOffset || undefined });
    },
  });

  const variables = useMemo(
    () => ({
      sort: sortString,
      limit: pageSize,
      status: filter,
      filter: filterQuery,
      delegateOf,
      offset: currentPage.offset,
    }),
    [delegateOf, filter, pageSize, sortString, currentPage, filterQuery],
  );

  const { data, loading, error } = useQuery(GET_MY_EXPENSES, {
    variables,
    fetchPolicy: "network-only",
  });

  const myExpenses = data?.myExpenses;
  const isLoading = loading && !myExpenses;
  const isFiltering = loading && !!myExpenses;
  const items = myExpenses?.items || [];

  const [receiptPreviewData, setReceiptPreviewData] = useState<{
    ID: string;
    getMapScreenshot: boolean;
  } | null>(null);

  const handleReceiptPreviewClose = useCallback(() => {
    setReceiptPreviewData(null);
  }, []);

  const handleThumbnailClick = useCallback((expenseID: string, getMapScreenshot: boolean) => {
    setReceiptPreviewData({
      ID: expenseID,
      getMapScreenshot,
    });
  }, []);

  const columns = useMyExpenseColumns(
    items,
    isMobile,
    handleThumbnailClick,
    sort,
    orgDwollaCustomerData,
  ) as ColumnProps<unknown>[];

  const handleChange = async (pagination, _, sorter) => {
    if (
      !isEmpty(sorter) &&
      currentPage.pageNumber === pagination.current &&
      pageSize === pagination.pageSize
    ) {
      const newValue = {
        fieldId: sorter.field,
        direction:
          sorter.order === SorterDirectionType.ascend
            ? SortDirectionType.asc
            : SortDirectionType.desc,
      };
      sortChanged(newValue);
    }
  };

  const handlePaginationClick = useCallback(
    (newPage: number, newPageSize: number) => {
      if (!myExpenses) return;
      const {
        pagination: { previousOffset, offset: nextOffset },
      } = myExpenses;

      if (newPageSize) {
        onPageChange({ pageNumber: 1, offset: undefined });
        setTabPageSize(activeTab, newPageSize);

        return;
      }

      // Page next
      let cursor;
      if (newPage > currentPage.pageNumber) {
        cursor = nextOffset;
      } else {
        cursor = newPage === 1 ? null : previousOffset;
      }

      onPageChange({ pageNumber: newPage, offset: cursor });
    },
    [currentPage, activeTab, myExpenses, onPageChange, setTabPageSize],
  );

  if (error) {
    return <ComponentError size="large" />;
  }

  return (
    <>
      <Spin {...{ spinning: isLoading, bordered: !virtualMultiCardEnabled }}>
        <TableStyled
          {...{
            title: virtualMultiCardEnabled ? (
              <MyExpensesTabs
                {...{
                  delegateOf,
                  onTabChange,
                  activeTab,
                }}
              />
            ) : undefined,
            $virtualMultiCardEnabled: virtualMultiCardEnabled,
            id: "my-expenses-table",
            dataSource: items,
            columns,
            rowKey: "ID",
            onPaginationClick: handlePaginationClick,
            onChange: handleChange,
            onSortChanged: sortChanged,
            sortFieldId: sort.sortFieldId || undefined,
            sortDirection: sort.sortDirection || undefined,
            pagination: {
              current: currentPage.pageNumber,
              pageSize,
              position: "both",
              showTotal: (total, range) => `${range[0]}-${range[1]} of ${total}`,
              total: myExpenses?.pagination.totalItems,
              pageSizeOptions: PAGE_SIZES,
              showSizeChanger: true,
              hideOnSinglePage: false,
              onShowSizeChange: handlePaginationClick,
            },
            loading: isFiltering,
            emptyStateParams: {
              description: "No expenses yet",
              styling: { marginTop: "2rem" },
              image: virtualMultiCardEnabled ? <EmptyStateImage /> : undefined,
            },
            onRow: ({ ID, isOOP, isMileage }) => ({
              onClick: () => onExpenseSelected(ID, { isOOP, isMileage }),
            }),
          }}
        />
      </Spin>
      {receiptPreviewData && !smartReceiptViewerEnhancements && (
        <ExpenseReceiptModal
          {...{
            expenseData: receiptPreviewData,
            onClose: handleReceiptPreviewClose,
          }}
        />
      )}
      {receiptPreviewData && smartReceiptViewerEnhancements && (
        <ExpenseReceiptPreview expense={receiptPreviewData} onClose={handleReceiptPreviewClose} />
      )}
    </>
  );
};

export default MyExpensesList;
