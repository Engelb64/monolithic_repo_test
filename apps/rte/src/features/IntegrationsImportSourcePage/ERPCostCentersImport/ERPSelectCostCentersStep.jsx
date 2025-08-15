import { useEffect, useState } from "react";
import { capitalize, difference, get, uniq } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Heading, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import {
  createTreeFromList,
  findRelatives,
  removeChildrenOfCostCenter,
} from "../../../utils/costCenter";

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

      & td:first-child {
        visibility: hidden;
      }
    }
  }
`;

const ERPSelectCostCentersStep = ({
  costCenters,
  costCenterSource,
  data: wizardData,
  connector,
  loading,
  onSelectionChanged,
}) => {
  const [data, setData] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [expandedRowKeys, setExpandedRowKeys] = useState([]);

  useEffect(() => {
    if (loading || !costCenters || !costCenters.length) {
      return;
    }
    const ccs = [...costCenters];
    const allKeys = ccs.map((item) => item.ID);
    const keysNotSync =
      get(wizardData, "selectedCostCenterIds") ||
      costCenters.filter((c) => !c.isSynced && c.parentID).map((item) => item.ID);
    setData(createTreeFromList(ccs));
    setExpandedRowKeys(allKeys);
    setSelectedKeys(keysNotSync);
    if (onSelectionChanged) {
      onSelectionChanged(keysNotSync, keysNotSync.length > 0);
    }
  }, [loading, costCenters, onSelectionChanged, wizardData]);

  const handleSelectAll = (p1, newSelectedRows) => {
    const keys = newSelectedRows.map((c) => c.ID);
    setSelectedKeys(keys);
    if (onSelectionChanged) {
      onSelectionChanged(keys);
    }
  };

  const handleSelectionChange = (newSelectedKeys) => {
    let selectRows = [...newSelectedKeys];
    if (newSelectedKeys.length && newSelectedKeys.length !== costCenters.length) {
      const newKeys = difference(newSelectedKeys, selectedKeys);
      const removedKeys = difference(selectedKeys, newSelectedKeys);
      removedKeys.forEach((k) => {
        const viable = removeChildrenOfCostCenter(costCenters, k);
        selectRows = newSelectedKeys.filter((id) => viable.find((item) => item.ID === id));
      });
      newKeys.forEach((k) =>
        selectRows.push(
          ...findRelatives(costCenters, k)
            .filter((c) => !c.isSynced)
            .map((c) => c.ID),
        ),
      );
    }
    const rows = uniq([...selectRows]);
    setSelectedKeys(rows);
    if (onSelectionChanged) {
      onSelectionChanged(rows);
    }
  };

  const columns = [
    {
      title: `${capitalize(costCenterSource.singular)} name`,
      dataIndex: "name",
      render: (val) => <BoldLabel data-testid="cost-center-name-cell">{val}</BoldLabel>,
    },
  ];

  return (
    <>
      <Heading as="h3">Select {capitalize(costCenterSource.plural)}</Heading>
      <SubTitle>
        Center maps your {connector.shortName} {costCenterSource.plural} to cost centers. Select all
        the {costCenterSource.plural} that you wish to import to Center.
      </SubTitle>
      <TableStyled
        id="import-cost-centers-table"
        dataSource={data}
        columns={columns}
        rowKey="ID"
        title={`${connector.shortName} ${capitalize(costCenterSource.plural)}`}
        defaultExpandAllRows
        expandedRowKeys={expandedRowKeys}
        expandIcon={() => <span />}
        emptyStateParams={{ description: "No cost centers to import" }}
        rowClassName={(record) =>
          !record.parentID || record.isSynced
            ? "erp-accounts-list-row-synced"
            : "erp-accounts-list-row"
        }
        rowSelection={{
          selectedRowKeys: selectedKeys,
          onChange: handleSelectionChange,
          onSelectAll: handleSelectAll,
          getCheckboxProps: (record) => ({
            disabled: !record.parentID || record.isSynced,
          }),
        }}
        loading={loading}
      />
    </>
  );
};

ERPSelectCostCentersStep.propTypes = {
  costCenters: PropTypes.array,
  costCenterSource: PropTypes.object,
  connector: PropTypes.object.isRequired,
  data: PropTypes.any,
  loading: PropTypes.bool,
  onSelectionChanged: PropTypes.func,
};

export default ERPSelectCostCentersStep;
