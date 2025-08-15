import { useCallback } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Col, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import AuditImage from "../../assets/imgs/Audit_Icon.svg?react";
import FlaggedImage from "../../assets/imgs/Flagged_Icon.svg?react";
import { constructFilterQuery } from "../../common/core-refactor/utils";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import SpendKPI from "../Dashboards/Tiles/SpendKPI";

const FlaggedIcon = styled(FlaggedImage)`
  height: 100%;
  width: 100%;
  fill: ${Colors.light_red};
`;

const AuditIcon = styled(AuditImage)`
  height: 100%;
  width: 100%;
  fill: ${Colors.light_green};
`;

const MyApprovalsKPIs = ({
  onTileActionClick,
  activeTile,
  onSubmitBulkAction,
  isBulkActionsDisabled,
  expenseStatus,
  priorityRole,
  approvalStatus,
  searchQuery,
}) => {
  const queryObject = {
    auditCleared: {
      id: "audit-cleared",
      filter: {
        status: {
          operator: "eq",
          value: expenseStatus,
        },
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
        status: {
          operator: "eq",
          value: expenseStatus,
        },
        isPersonal: { operator: "eq", value: true },
        "flags.group.type": {
          operator: "eq",
          value: "policyViolation",
        },
      },
    },
  };

  const getKPIFilter = useCallback(
    (filters, searchBarQuery) => constructFilterQuery({ ...filters, ...searchBarQuery }),
    [],
  );
  const isActiveID = (queryKey) => activeTile === queryObject[queryKey].id;

  return (
    <Row gutter={24}>
      <Col lg={8} md={24}>
        <SpendKPI
          filterQuery={getKPIFilter(queryObject.auditCleared.filter, searchQuery)}
          priorityRole={priorityRole}
          approvalStatus={approvalStatus}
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
                    onTileActionClick(queryObject.auditCleared.filter, queryObject.auditCleared.id);
                  },
            });
            return tileActions;
          })()}
        />
      </Col>
      <Col lg={8} md={24}>
        <SpendKPI
          filterQuery={getKPIFilter(queryObject.flagged.filter, searchQuery)}
          priorityRole={priorityRole}
          approvalStatus={approvalStatus}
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
    </Row>
  );
};

MyApprovalsKPIs.propTypes = {
  activeTile: PropTypes.string,
  onTileActionClick: PropTypes.func,
  onSubmitBulkAction: PropTypes.func,
  isBulkActionsDisabled: PropTypes.bool,
  expenseStatus: PropTypes.string,
  priorityRole: PropTypes.string,
  approvalStatus: PropTypes.string,
  searchQuery: PropTypes.object,
};

export default MyApprovalsKPIs;
