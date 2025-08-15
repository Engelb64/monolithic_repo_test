import { useState } from "react";
import type * as React from "react";
import { useLazyQuery } from "react-apollo";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import { GET_EXPENSES_VIEW_ONLY_IDS } from "../../services/graphql/queries";
import type { Expense } from "./types";

const BulkUnarchiveStatusLineStyled = styled.div`
  background: ${Colors.bg_gray};
  text-align: center;
  margin-bottom: 1.5rem;
  padding: 0.4375rem;
`;

const SelectOrClearAllStyled = styled.span`
  color: ${Colors.link_blue};
  font-weight: bold;
  margin-left: 2.5rem;
  cursor: ${({ onClick }) => (onClick ? "pointer" : "default")};
`;

const getItems = (items) => items?.map((item) => item.ID || "");
type ExpenseBulkUnarchiveStatusLineProps = {
  filter: string;
  pageSize: number;
  pendingUnarchive: boolean;
  selectedExpensesOnCurrentPage: string[];
  selectedRowKeys: string[];
  setSelectedRowKeys: (rowKeys: string[]) => void;
  setSelectedRows: (rows: Expense[]) => void;
  totalItems: number;
};

const ExpenseBulkUnarchiveStatusLine: React.FC<ExpenseBulkUnarchiveStatusLineProps> = ({
  selectedRowKeys,
  pageSize,
  filter,
  totalItems,
  setSelectedRowKeys,
  setSelectedRows,
  selectedExpensesOnCurrentPage,
  pendingUnarchive,
}: ExpenseBulkUnarchiveStatusLineProps) => {
  const queryName = GET_EXPENSES_VIEW_ONLY_IDS;
  const variables = {
    filter,
    limit: totalItems,
    returnOnlyIDs: true,
    viewName: "fm-archived",
  };

  const [fetchData] = useLazyQuery(queryName, {
    variables,
    fetchPolicy: "cache-and-network",
    onCompleted: (res: { expensesViewOnlyIDs: { ID: string }[] }) => {
      setSelectedRowKeys(getItems(res?.expensesViewOnlyIDs));
      setSelecting(false);
    },
  });
  const [selecting, setSelecting] = useState(false);
  const handleSelectAllClick = () => {
    fetchData();
    setSelecting(true);
  };

  const handleClearAllClick = () => {
    setSelectedRowKeys([]);
    setSelectedRows([]);
  };

  const isAllSelected = selectedRowKeys.length === totalItems;

  const isAllSelectedOnPage = selectedExpensesOnCurrentPage.length === pageSize;
  return (
    <BulkUnarchiveStatusLineStyled>
      {isAllSelected ? (
        <>
          All {totalItems} expenses that match this criteria are selected
          {!pendingUnarchive && (
            <SelectOrClearAllStyled onClick={handleClearAllClick}>
              Clear selection
            </SelectOrClearAllStyled>
          )}
        </>
      ) : (
        <>
          {isAllSelectedOnPage && "All"} {selectedExpensesOnCurrentPage?.length} expenses on this
          page are selected.
          {selecting ? (
            <SelectOrClearAllStyled {...{ cursor: "pointer" }}>
              {" "}
              Selecting...
            </SelectOrClearAllStyled>
          ) : (
            !(isAllSelected || pendingUnarchive) && (
              <SelectOrClearAllStyled onClick={handleSelectAllClick}>
                Select all {totalItems} expenses that match this criteria
              </SelectOrClearAllStyled>
            )
          )}
        </>
      )}
    </BulkUnarchiveStatusLineStyled>
  );
};
export default ExpenseBulkUnarchiveStatusLine;
