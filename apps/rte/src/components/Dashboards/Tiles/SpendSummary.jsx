import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";
import media from "styled-media-query";

import { FormattedNumber } from "@core/ui-legacy";

import { constructFilterQuery } from "../../../common/core-refactor/utils";
import { SPEND_SUMMARY } from "../../../services/graphql/queries";
import ComponentError from "../../ComponentError";
import DashboardTile from "../DashboardTile";
import { PivotTypes } from "../DashboardUtil";
import Summary from "../Views/Summary";

const DashboardTileStyled = styled(DashboardTile)`
  ${media.greaterThan("medium")`
    .ant-card-body {
      display: flex;
      padding: 0;
    }
  `};

  min-height: 5.75rem;
`;

const SpendSummary = ({
  path,
  // dateRange, CV3-4224 disable projected expenses
  queryFilter,
  pivotType,
  itemID,
  loading,
}) => {
  const filter = useMemo(() => constructFilterQuery(queryFilter), [queryFilter]);

  const {
    data,
    loading: loadingData,
    error,
  } = useQuery(SPEND_SUMMARY, {
    variables: {
      filter,
      itemID,
      path,
      pivotType: PivotTypes[pivotType].name.toLowerCase(),
    },
    fetchPolicy: "cache-and-network",
  });

  const [indicators, setIndicators] = useState([]);

  useEffect(() => {
    // CV3-4224 disable projected expenses
    /*
        const calculateProjected = (spendSummary, dateRangeObject) => {
          if (!spendSummary.spend || !spendSummary.expenseCount) {
            return 0;
          }
          const days = moment().diff(dateRangeObject.start, 'days');
          let totalDays;
          switch (dateRangeObject.label) {
            case MonthToDate.label:
              totalDays = moment().daysInMonth();
              break;
            case QuarterToDate.label:
              totalDays = 91;
              break;
            case YearToDate.label:
              totalDays = 365;
              break;
            default:
              totalDays = 1;
          }
          return (spendSummary.spend / (days + 1)) * totalDays;
        };
      */

    if (!loadingData && !error && data?.spendSummary) {
      const { spendSummary } = data;
      const array = [];

      const spend = spendSummary.spend ? spendSummary.spend : 0;
      const average = spendSummary.average ? spendSummary.average : 0;
      const count = spendSummary.expenseCount ? spendSummary.expenseCount : 0;

      array.push(
        {
          label: "Spend",
          value: (
            <FormattedNumber value={spend} decimalPrecision={2} shortFormat={spend > 100000} />
          ),
        },
        {
          label: "Expenses",
          value: count,
        },
        {
          label: "Avg. expense",
          value: <FormattedNumber value={average} decimalPrecision={2} />,
        },
      );
      // CV3-4224 disable projected expenses
      /*
        if (dateRange.label && pivotType) {
          const projected = calculateProjected(spendSummary, dateRange);
          array.push({
            label: 'Projected',
            value: (
              <FormattedNumber
                value={projected}
                decimalPrecision={2}
                shortFormat={projected > 100000}
              />
            ),
            color: Colors.monumental,
          });
        }
        */
      setIndicators(array);
    }
  }, [data, error, loadingData]);

  const isLoading = !data?.spendSummary && (loadingData || loading);

  return (
    <DashboardTileStyled loading={isLoading} bordered={false}>
      {error ? <ComponentError bordered={false} /> : <Summary indicators={indicators} />}
    </DashboardTileStyled>
  );
};

SpendSummary.propTypes = {
  path: PropTypes.string,
  // dateRange: DateRangeObject, CV3-4224 disable projected expenses
  queryFilter: PropTypes.object,
  pivotType: PropTypes.string,
  itemID: PropTypes.string,
  loading: PropTypes.bool,
};

export default SpendSummary;
