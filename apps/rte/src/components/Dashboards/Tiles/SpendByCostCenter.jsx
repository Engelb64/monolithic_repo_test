import { useMemo } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { convertToDollars, generateRandomString } from "@core/ui-legacy/utils";

import { constructFilterQuery } from "../../../common/core-refactor/utils";
import { SPEND_BY } from "../../../services/graphql/queries";
import ComponentError from "../../ComponentError";
import { PivotNames } from "../DashboardUtil";
import { gradient } from "../Gradient";
import BarChart from "../Views/BarChart";
import DashboardTileStyled from "./DashboardTileStyled";

const SpendByCostCenter = ({ path, queryFilter, loading, onDrillDownClick }) => {
  const filter = useMemo(() => constructFilterQuery(queryFilter), [queryFilter]);

  const {
    data,
    loading: loadingData,
    error,
  } = useQuery(SPEND_BY, {
    variables: {
      filter,
      path,
      pivotType: PivotNames.costCenter,
    },
    fetchPolicy: "cache-and-network",
  });

  const isLoading = !data?.spendBy && (loading || loadingData);

  const chartData = useMemo(() => {
    if (data?.spendBy) {
      return data.spendBy
        .sort((a, b) => b.amount - a.amount)
        .map((item, index, array) => ({
          key: item.key === "-1" ? generateRandomString() : item.key,
          checked: true,
          x: item.label,
          y: convertToDollars(item.amount),
          tx: item.expenseCount,
          color: gradient[Math.trunc((gradient.length / array.length) * index) % 255],
        }));
    }
    return [];
  }, [data]);

  return (
    <DashboardTileStyled title="Spend by Cost Center" bordered loading={isLoading} blur>
      {error ? (
        <ComponentError bordered={false} size="large" />
      ) : (
        <BarChart
          data={chartData}
          columns={["Cost Center", "Actuals"]}
          loading={isLoading}
          pivotType={PivotNames.costCenter}
          onDrillDownClick={onDrillDownClick}
        />
      )}
    </DashboardTileStyled>
  );
};

SpendByCostCenter.propTypes = {
  path: PropTypes.string,
  queryFilter: PropTypes.object,
  onDrillDownClick: PropTypes.func,
  loading: PropTypes.bool,
};

SpendByCostCenter.defaultProps = {
  queryFilter: {},
  path: "0",
};

export default SpendByCostCenter;
