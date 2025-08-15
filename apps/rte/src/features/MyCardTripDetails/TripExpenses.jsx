import { useState } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { Table } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";
import { GET_EXPENSES } from "../../services/graphql/queries";
import { GET_EXPENSES_PAGE_SIZE } from "../../utils/expense";
import { SearchBar } from "./SearchBar";
import {
  renderAmountCell,
  renderExpenseCell,
  renderFlagsCell,
  renderTransactionCell,
  renderTravelerCell,
} from "./TableCells";

const DEFAULT_PAGE_SIZE = 25;
const DEFAULT_PAGE_NUMBER = 1;

export const TripExpenses = ({ tripId }) => {
  const [offset, setOffset] = useState(null);
  const [pageNumber, setCurrentPage] = useState(DEFAULT_PAGE_NUMBER);
  const [searchFilter, setSearchFilter] = useState("");

  const { data, loading } = useQuery(GET_EXPENSES, {
    fetchPolicy: "network-only",
    nextFetchPolicy: "cache-first",
    variables: {
      filter: `fields.travel.tripID[eq]:${tripId}${searchFilter}`,
      limit: DEFAULT_PAGE_SIZE,
      offset,
      withoutCheckRoles: true,
    },
  });

  const getColumns = () => [
    {
      title: "Transaction",
      dataIndex: "merchant.name",
      key: "merchant",
      className: "wrap-text",
      render: renderTransactionCell,
    },
    {
      title: "Traveler/Approver",
      dataIndex: "user.fullName",
      key: "fullName",
      className: "wrap-text",
      render: renderTravelerCell,
    },
    {
      title: "Expense Info",
      dataIndex: "costCenterName",
      key: "expense",
      className: "wrap-text",
      render: renderExpenseCell,
    },
    {
      title: "Flags",
      dataIndex: "bubbles",
      key: "bubbles",
      render: renderFlagsCell,
    },
    {
      title: "Amount",
      dataIndex: "amount",
      key: "amount",
      align: "right",
      render: renderAmountCell,
    },
  ];

  const onPaginationClick = (newPage) => {
    const expensePagination = get(data, "expenses.pagination", data.expenses.pagination);
    const isReversed = pageNumber > newPage;
    const { previousOffset, offset } = expensePagination;
    setCurrentPage(newPage);
    setOffset(isReversed ? previousOffset : offset);
  };

  const onSearch = (values) => {
    if (values.length) {
      const filterString = values.reduce((acc, item) => {
        acc += `;${item.field}[contains]:${item.value}`;
        return acc;
      }, "");
      setCurrentPage(DEFAULT_PAGE_NUMBER);
      setOffset(null);
      setSearchFilter(filterString);
    } else {
      setSearchFilter("");
    }
  };

  return (
    <>
      <PageTitle>Trip Expenses</PageTitle>
      <SearchBar onSearch={onSearch} />
      <Table
        id="my-trips-expenses-table"
        dataSource={data?.expenses?.items || []}
        columns={getColumns()}
        rowKey="ID"
        loading={loading}
        pagination={{
          defaultPageSize: DEFAULT_PAGE_SIZE,
          current: pageNumber,
          hideOnSinglePage: false,
          pageSizeOptions: GET_EXPENSES_PAGE_SIZE,
          position: "bottom",
          showTotal: (total, range) => `${range[0]}-${range[1]} of ${total}`,
          total: data?.expenses?.pagination?.totalItems,
        }}
        emptyStateParams={{
          description: "No expenses yet",
          styling: { marginTop: "2rem" },
        }}
        onPaginationClick={onPaginationClick}
      />
    </>
  );
};

TripExpenses.propTypes = {
  tripId: PropTypes.string.isRequired,
};
