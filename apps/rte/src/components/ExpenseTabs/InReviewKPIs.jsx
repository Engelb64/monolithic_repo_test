import { useCallback } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Col, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuditImage from "../../assets/imgs/Audit_Icon.svg?react";
import FlaggedImage from "../../assets/imgs/Flagged_Icon.svg?react";
import InReviewImage from "../../assets/imgs/InReview_Tile.svg?react";
import { constructFilterQuery } from "../../common/core-refactor/utils";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import { EMAIL_REMINDER_TYPES } from "../../utils/constants";
import { getStatusGroups } from "../../utils/expense";
import SpendKPI from "../Dashboards/Tiles/SpendKPI";

const FlaggedIcon = styled(FlaggedImage)`
  height: 100%;
  width: 100%;
  fill: ${Colors.light_red};
`;

const InReviewIcon = styled(InReviewImage)`
  height: 100%;
  width: 100%;
  fill: ${Colors.light_blue};
`;

const AuditIcon = styled(AuditImage)`
  height: 100%;
  width: 100%;
  fill: ${Colors.light_green};
`;

const expenseStatus = getStatusGroups("inReview");
const inReviewStatus = { operator: "eq", value: expenseStatus };
const queryObject = {
  inReview: {
    id: "in-review-expenses",
    filter: { status: inReviewStatus },
  },
  auditCleared: {
    id: "audit-cleared",
    filter: {
      status: inReviewStatus,
      isPersonal: { operator: "eq", value: false },
      "flags.group.type": {
        operator: "neq",
        value: "policyViolation",
      },
    },
  },
  flagged: {
    id: "flagged-expenses",
    filter: {
      status: inReviewStatus,
      isPersonal: { operator: "eq", value: true },
      "flags.group.type": {
        operator: "eq",
        value: "policyViolation",
      },
    },
  },
};

const InReviewKPI = ({
  onTileActionClick,
  activeTile,
  onSendEmailReminder,
  onSubmitBulkAction,
  isBulkActionsDisabled,
  hideInReview,
  hideAuditClear,
  hideFlagged,
  searchQuery,
}) => {
  const getKPIFilter = useCallback(
    (filters, searchBarQuery) => constructFilterQuery({ ...filters, ...searchBarQuery }),
    [],
  );
  const isActiveID = (queryKey) => activeTile === queryObject[queryKey].id;

  return (
    <Row gutter={24}>
      {!hideInReview && (
        <Col lg={8} md={24}>
          <SpendKPI
            filterQuery={getKPIFilter(queryObject.inReview.filter, searchQuery)}
            kpiID={queryObject.inReview.id}
            kpiLabel="in Review"
            icon={<InReviewIcon role="img" aria-label="In Review" />}
            iconColor={Colors.light_blue}
            tileActions={
              onSendEmailReminder && [
                {
                  label: "Send reminders",
                  handler: () =>
                    onSendEmailReminder(
                      EMAIL_REMINDER_TYPES.pendingApproval,
                      constructFilterQuery(searchQuery),
                    ),
                },
              ]
            }
          />
        </Col>
      )}
      {!hideAuditClear && (
        <Col lg={8} md={24}>
          <SpendKPI
            filterQuery={getKPIFilter(queryObject.auditCleared.filter, searchQuery)}
            kpiID={queryObject.auditCleared.id}
            kpiLabel="Audit cleared"
            icon={<AuditIcon role="img" aria-label="Audit Cleared" />}
            iconColor={Colors.light_green}
            tileActions={(() => {
              const tileActions = [];
              if (onSubmitBulkAction) {
                tileActions.push({
                  label: "Approve all",
                  disabled: isBulkActionsDisabled,
                  handler: () => {
                    onSubmitBulkAction(ASYNC_JOB.ApproveAll);
                  },
                });
              }
              tileActions.push({
                label: isActiveID("auditCleared") ? "Clear filter" : "Apply filter",
                handler: isActiveID("auditCleared")
                  ? () => onTileActionClick({}, "")
                  : () => {
                      onTileActionClick(
                        queryObject.auditCleared.filter,
                        queryObject.auditCleared.id,
                      );
                    },
              });
              return tileActions;
            })()}
          />
        </Col>
      )}
      {!hideFlagged && (
        <Col lg={8} md={24}>
          <SpendKPI
            filterQuery={getKPIFilter(queryObject.flagged.filter, searchQuery)}
            kpiID={queryObject.flagged.id}
            kpiLabel="Flagged"
            icon={<FlaggedIcon role="img" aria-label="Flagged" />}
            iconColor={Colors.light_red}
            tileActions={[
              {
                label: isActiveID("flagged") ? "Clear filter" : "Apply filter",
                handler: isActiveID("flagged")
                  ? () => onTileActionClick({}, "")
                  : () => onTileActionClick(queryObject.flagged.filter, queryObject.flagged.id),
              },
            ]}
          />
        </Col>
      )}
    </Row>
  );
};

InReviewKPI.propTypes = {
  activeTile: PropTypes.string,
  onTileActionClick: PropTypes.func,
  onSendEmailReminder: PropTypes.func,
  onSubmitBulkAction: PropTypes.func,
  isBulkActionsDisabled: PropTypes.bool,
  hideInReview: PropTypes.bool,
  hideAuditClear: PropTypes.bool,
  hideFlagged: PropTypes.bool,
  searchQuery: PropTypes.object,
};

export default InReviewKPI;
