import { useMemo, useRef } from "react";
import { get, keyBy } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Heading, OverlineLabel, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { ErrorIcon, LoadingIcon, SuccessIcon } from "../../../components/ProgressStatusIcons";
import { createTreeFromList, findParents } from "../../../utils/costCenter";

const OverlineLabelStyled = styled(OverlineLabel)`
  display: inline-block;
`;

const BoldLabel = styled.span`
  font-weight: 700;
`;

const SubTitle = styled.p`
  padding-top: 0.625rem;
  color: ${Colors.monumental};
  max-width: 45rem;
`;

const TableStyled = styled(Table)`
  padding-bottom: 2rem;

  && {
    tr.ant-table-row.erp-accounts-list-row {
      color: ${Colors.midnight};
    }

    tr.ant-table-row.erp-accounts-list-row-synced {
      color: ${Colors.monumental};
    }
  }
`;

const tableId = "review-import-cost-centers-table";

const ERPReviewImportCostCentersStep = ({
  costCenters,
  costCenterSource,
  data: wizardData,
  connector,
}) => {
  const ccMap = useRef(keyBy(costCenters, "ID"));

  const dataSource = useMemo(() => {
    const selectedCostCenterIds = get(wizardData, "selectedCostCenterIds", []);
    return createTreeFromList(findParents(costCenters, selectedCostCenterIds, true));
  }, [costCenters, wizardData]);

  const getText = (cc) => {
    const verb = cc.isNew ? "created" : "updated";
    if (!cc.parentID) {
      return `Cost center will be ${verb}`;
    }
    return `Cost center will be ${verb} within the ${get(
      ccMap.current[cc.parentID],
      "name",
      "",
    )} cost center`;
  };

  const columns = [
    {
      title: `${costCenterSource.singular} name`,
      dataIndex: "name",
      render: (value, record) =>
        !record.parentID || record.isSynced ? (
          <BoldLabel data-testid="cost-center-name-cell">{value}</BoldLabel>
        ) : (
          <OverlineLabelStyled
            label={<BoldLabel data-testid="cost-center-name-cell">{value}</BoldLabel>}
            text={getText(record)}
            styleText={{ fontSize: "0.75rem", fontWeight: 400 }}
          />
        ),
    },
    {
      title: "Synced",
      dataIndex: "importStatus",
      width: 50,
      align: "center",
      render: (val) => {
        if (val) {
          const { status, message } = val;
          if (status === "inProgress") {
            return <LoadingIcon data-testid="sync-inprogress-icon" />;
          }
          if (status === "error") {
            return (
              <ErrorIcon data-testid="sync-error-icon" message={message} containerId={tableId} />
            );
          }
          return <SuccessIcon data-testid="sync-success-icon" />;
        }
        return null;
      },
    },
  ];

  return (
    <>
      <Heading as="h3">Review & Import</Heading>
      <SubTitle>
        Center will create a cost center for each of your {connector.shortName}{" "}
        {costCenterSource.plural}. Review the list and start import to begin.
      </SubTitle>
      <TableStyled
        id={tableId}
        dataSource={dataSource}
        columns={columns}
        rowKey="ID"
        title="Cost Centers"
        defaultExpandAllRows
        expandIcon={() => <span />}
        emptyStateParams={{ description: "No cost centers to import" }}
        rowClassName={(record) =>
          !record.parentID || record.isSynced
            ? "erp-accounts-list-row-synced"
            : "erp-accounts-list-row"
        }
      />
    </>
  );
};

ERPReviewImportCostCentersStep.propTypes = {
  costCenters: PropTypes.array,
  costCenterSource: PropTypes.object,
  data: PropTypes.object,
  connector: PropTypes.object.isRequired,
};

export default ERPReviewImportCostCentersStep;
