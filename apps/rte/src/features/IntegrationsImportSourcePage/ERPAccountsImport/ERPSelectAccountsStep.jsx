import { useEffect, useState } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Checkbox, Heading, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import Section from "../../../components/Section";

const NavyBoldLabel = styled.span`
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

const ERPSelectAccountsStep = ({
  accounts,
  data: wizardData,
  connector,
  loading,
  onSelectionChanged,
  onShowSyncedToggled,
}) => {
  const showSynced = get(wizardData, "showSynced", false);
  const selectedIds = get(wizardData, "selectedAccountsIds", []);
  const [data, setData] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState(selectedIds);
  const [sortOrder, setSortOrder] = useState({
    name: "ascend",
  });

  useEffect(() => {
    if (loading || !accounts || !accounts.length) {
      return;
    }
    const allKeysNotSync = accounts.filter((account) => !account.isSynced);
    const accs = showSynced ? accounts : allKeysNotSync;
    if (onSelectionChanged) {
      onSelectionChanged([], allKeysNotSync.length > 0);
    }

    setData(accs);
  }, [loading, accounts, showSynced, onSelectionChanged]);

  const handleSelectionChange = (newSelectedKeys) => {
    setSelectedKeys(newSelectedKeys);
    if (onSelectionChanged) {
      onSelectionChanged(newSelectedKeys);
    }
  };

  const handleTableChange = (pagination, filters, { order, columnKey }) => {
    const sortObj = {
      name: null,
      code: null,
      type: null,
      [columnKey]: order || "ascend",
    };
    setSortOrder(sortObj);
  };

  const handleCheckboxChange = (e) => {
    const show = e.target.checked;
    const filteredERPAccounts = accounts.filter((account) => (show ? true : !account.isSynced));
    setData(filteredERPAccounts);
    if (onShowSyncedToggled) {
      onShowSyncedToggled(show);
    }
  };

  const prepareString = (a) => (a || "").toLowerCase();
  const getSorter = (key) => (a, b) => prepareString(a[key]).localeCompare(prepareString(b[key]));

  const cols = [
    {
      title: "Account name (ERP)",
      dataIndex: "name",
      defaultSortOrder: "ascend",
      sortOrder: sortOrder.name,
      sorter: getSorter("name"),
      render: (val) => <NavyBoldLabel data-testid="account-name-cell">{val}</NavyBoldLabel>,
    },
    {
      title: "Account name (Center)",
      dataIndex: "centerName",
      defaultSortOrder: "ascend",
      sortOrder: sortOrder.centerName,
      sorter: getSorter("centerName"),
      render: (val) => (
        <NavyBoldLabel key={val} data-testid="center-name-cell">
          {val}
        </NavyBoldLabel>
      ),
    },
    {
      title: "Code",
      dataIndex: "code",
      sortOrder: sortOrder.code,
      sorter: getSorter("code"),
    },
    {
      title: "Detail type",
      dataIndex: "type",
      sortOrder: sortOrder.type,
      sorter: getSorter("type"),
    },
  ];

  return (
    <>
      <Section>
        <Heading as="h3">Select Accounts</Heading>
        <SubTitle>
          Center creates an expense type for each of your {connector.shortName} accounts. All
          accounts are selected for import by default. Review the list and deselect any account you
          do not want to import.
        </SubTitle>
      </Section>
      <Section>
        <Checkbox defaultChecked={showSynced} onChange={handleCheckboxChange}>
          Show previously imported
        </Checkbox>
      </Section>
      <TableStyled
        id="erp-import-accounts-table"
        data-testid="erp-import-accounts-table"
        dataSource={data}
        columns={cols}
        rowKey="ID"
        title={`${connector.shortName} Accounts`}
        emptyStateParams={{ description: "No accounts to import" }}
        onChange={handleTableChange}
        rowClassName={(rec) =>
          rec.isSynced ? "erp-accounts-list-row-synced" : "erp-accounts-list-row"
        }
        rowSelection={{
          selectedRowKeys: selectedKeys,
          onChange: handleSelectionChange,
          getCheckboxProps: (record) => ({
            disabled: record.isSynced,
          }),
        }}
        loading={loading}
      />
    </>
  );
};

ERPSelectAccountsStep.propTypes = {
  accounts: PropTypes.array,
  data: PropTypes.object,
  connector: PropTypes.object.isRequired,
  loading: PropTypes.bool,
  onSelectionChanged: PropTypes.func,
  onShowSyncedToggled: PropTypes.func,
};

export default ERPSelectAccountsStep;
