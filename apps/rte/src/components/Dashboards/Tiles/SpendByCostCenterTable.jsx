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

export const SpendByCostCenterTable = ({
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
    variables: { filter, path, pivotType: PivotNames.costCenter },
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
    <DashboardTableTile title="Spend by Cost Center" bordered loading={isLoading} blur>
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
          pivotType={PivotNames.costCenter}
          onDrillDownClick={onDrillDownClick}
          pagination={{ simple: true, hideOnSinglePage: true }}
        />
      )}
    </DashboardTableTile>
  );
};

SpendByCostCenterTable.propTypes = {
  path: PropTypes.string,
  queryFilter: PropTypes.object,
  showTotal: PropTypes.bool,
  loading: PropTypes.bool,
  onDrillDownClick: PropTypes.func,
};

SpendByCostCenterTable.defaultProps = {
  queryFilter: {},
  path: "0",
};

export default SpendByCostCenterTable;
