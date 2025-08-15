import { useCallback } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Col, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import FlaggedImage from "../../assets/imgs/Flagged_Icon.svg?react";
import UnsubmittedImage from "../../assets/imgs/Unsubmitted_Tile.svg?react";
import { constructFilterQuery } from "../../common/core-refactor/utils";
import { EMAIL_REMINDER_TYPES } from "../../utils/constants";
import { getStatusGroups } from "../../utils/expense";
import SpendKPI from "../Dashboards/Tiles/SpendKPI";

const FlaggedIcon = styled(FlaggedImage)`
  height: 100%;
  width: 100%;
  fill: ${Colors.light_red};
`;

const UnsubmittedIcon = styled(UnsubmittedImage)`
  height: 100%;
  width: 100%;
  fill: ${Colors.light_blue};
`;

const expenseStatus = getStatusGroups("unsubmitted");
const unsubmittedStatus = { value: expenseStatus, operator: "eq" };
const unsubmittedTileQueries = {
  delinquentExpenses: {
    id: "delinquent-expenses",
    query: {
      "flags.type": { value: "delinquentSubmission", operator: "eq" },
      status: unsubmittedStatus,
    },
  },
  unsubmittedExpenses: {
    id: "unsubmitted-expenses",
    query: { status: unsubmittedStatus },
  },
};

const UnsubmittedKPI = ({ activeTile, onTileActionClick, onSendEmailReminder, searchQuery }) => {
  const getKPIFilter = useCallback(
    (filters, searchBarQuery) => constructFilterQuery({ ...filters, ...searchBarQuery }),
    [],
  );
  const isActiveID = activeTile === unsubmittedTileQueries.delinquentExpenses.id;

  // TODO - Remove once CV3-4404 if fixed
  const tileActions = () => {
    const actions = [];
    if (onSendEmailReminder) {
      actions.push({
        label: "Send reminders",
        handler: () =>
          onSendEmailReminder(EMAIL_REMINDER_TYPES.delinquent, constructFilterQuery(searchQuery)),
      });
    }
    actions.push({
      label: isActiveID ? "Clear filter" : "Apply filter",
      handler: isActiveID
        ? () => onTileActionClick({}, "")
        : () =>
            onTileActionClick(
              unsubmittedTileQueries.delinquentExpenses.query,
              unsubmittedTileQueries.delinquentExpenses.id,
            ),
    });
    return actions;
  };
  return (
    <Row gutter={24}>
      <Col lg={8} md={24}>
        <SpendKPI
          filterQuery={getKPIFilter(unsubmittedTileQueries.unsubmittedExpenses.query, searchQuery)}
          kpiID={unsubmittedTileQueries.unsubmittedExpenses.id}
          kpiLabel="Unsubmitted expenses"
          icon={<UnsubmittedIcon role="img" aria-label="Unsubmitted" />}
          iconColor={Colors.light_blue}
          tileActions={
            onSendEmailReminder && [
              {
                label: "Send reminders",
                handler: () =>
                  onSendEmailReminder(
                    EMAIL_REMINDER_TYPES.unsubmitted,
                    constructFilterQuery(searchQuery),
                  ),
              },
            ]
          }
        />
      </Col>
      <Col lg={8} md={24}>
        <SpendKPI
          filterQuery={getKPIFilter(unsubmittedTileQueries.delinquentExpenses.query, searchQuery)}
          kpiID={unsubmittedTileQueries.delinquentExpenses.id}
          kpiLabel="Delinquent expenses"
          icon={<FlaggedIcon role="img" aria-label="Flagged" />}
          iconColor={Colors.light_red}
          tileActions={tileActions()}
        />
      </Col>
    </Row>
  );
};

UnsubmittedKPI.propTypes = {
  activeTile: PropTypes.string,
  searchQuery: PropTypes.object,
  onTileActionClick: PropTypes.func,
  onSendEmailReminder: PropTypes.func,
};

export default UnsubmittedKPI;
