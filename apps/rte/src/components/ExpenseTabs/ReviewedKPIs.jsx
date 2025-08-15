import { useCallback, useMemo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Col, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ReviewedImage from "../../assets/imgs/Reviewed_Tile.svg?react";
import { constructFilterQuery } from "../../common/core-refactor/utils";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import { getStatusGroups } from "../../utils/expense";
import SpendKPI from "../Dashboards/Tiles/SpendKPI";

const ReviewedIcon = styled(ReviewedImage)`
  height: 100%;
  width: 100%;
  fill: ${Colors.light_blue};
`;

const expenseStatus = getStatusGroups("reviewed");

const ReviewedKPI = ({ onSubmitBulkAction, isBulkActionsDisabled, searchQuery, customStatus }) => {
  const getKPIFilter = useCallback(
    (filters, searchBarQuery) => constructFilterQuery({ ...filters, ...searchBarQuery }),
    [],
  );

  const statusFilter = useMemo(() => {
    const filterValue = customStatus || expenseStatus;
    return {
      status: { operator: "eq", value: filterValue },
    };
  }, [customStatus]);

  return (
    <Row gutter={24}>
      <Col lg={8} md={24}>
        <SpendKPI
          filterQuery={getKPIFilter(statusFilter, searchQuery)}
          kpiID="reviewed-expenses"
          kpiLabel="Reviewed"
          icon={<ReviewedIcon role="img" aria-label="Reviewed" />}
          iconColor={Colors.light_blue}
          tileActions={(() => {
            const tileActions = [];
            if (onSubmitBulkAction) {
              tileActions.push({
                label: "Archive all reviewed",
                disabled: isBulkActionsDisabled,
                handler: () => {
                  onSubmitBulkAction(ASYNC_JOB.ArchiveAll);
                },
              });
            }
            return tileActions;
          })()}
        />
      </Col>
    </Row>
  );
};

ReviewedKPI.propTypes = {
  onSubmitBulkAction: PropTypes.func,
  isBulkActionsDisabled: PropTypes.bool,
  searchQuery: PropTypes.object,
  customStatus: PropTypes.string,
};

export default ReviewedKPI;
