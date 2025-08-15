import { useMemo } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { constructFilterQuery } from "../../../common/core-refactor/utils";
import { SPEND_BY } from "../../../services/graphql/queries";
import { sortData } from "../../../utils";
import ComponentError from "../../ComponentError";
import DashboardTableTile from "../DashboardTableTile";
import { PivotNames } from "../DashboardUtil";
import SpendTable from "../Views/Table";

export const SpendByExpenseTypeTable = ({
  path,
  queryFilter,
  showTotal,
  loading,
  onDrillDownClick,
}) => {
  const filter = useMemo(() => constructFilterQuery(queryFilter), [queryFilter]);

  const {
    data,
    loading: loadingData,
    error,
  } = useQuery(SPEND_BY, {
    variables: { filter, path, pivotType: PivotNames.expenseType },
    fetchPolicy: "cache-and-network",
  });

  const isLoading = !data?.spendBy && (loading || loadingData);

  const tableData = useMemo(() => {
    if (data?.spendBy) {
      return sortData(data.spendBy, ["label"], ["asc"]).map((item) => ({
        uid: item.ID,
        key: item.key,
        label: item.label,
        amount: item.amount,
        transactions: item.expenseCount,
      }));
    }
    return [];
  }, [data]);

  return (
    <DashboardTableTile title="Spend by Expense Type" bordered loading={isLoading} blur>
      {error ? (
        <ComponentError bordered={false} size="large" />
      ) : (
        <SpendTable
          data={tableData}
          avatar={false}
          columns={["Actuals"]}
          loading={isLoading}
          showTotal={showTotal}
          showTooltip={false}
          pivotType={PivotNames.expenseType}
          onDrillDownClick={onDrillDownClick}
          pagination={{ simple: true, hideOnSinglePage: true }}
        />
      )}
    </DashboardTableTile>
  );
};

SpendByExpenseTypeTable.propTypes = {
  path: PropTypes.string,
  queryFilter: PropTypes.object,
  showTotal: PropTypes.bool,
  loading: PropTypes.bool,
  onDrillDownClick: PropTypes.func,
};

SpendByExpenseTypeTable.defaultProps = {
  queryFilter: {},
  path: "0",
};

export default SpendByExpenseTypeTable;
