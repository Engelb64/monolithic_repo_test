import { useMemo } from "react";
import { get, intersectionWith } from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Heading, OverlineLabel, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { ErrorIcon, LoadingIcon, SuccessIcon } from "../../../components/ProgressStatusIcons";

const OverlineLabelStyled = styled(OverlineLabel)`
  display: inline-block;
`;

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
`;

const tableId = "review-import-expense-types-table";

const ERPReviewImportAccountsStep = ({ accounts, data: wizardData, connector }) => {
  const dataSource = useMemo(() => {
    const selectedAccountsIds = get(wizardData, "selectedAccountsIds", []);
    return intersectionWith(accounts, selectedAccountsIds, (a, b) => a.ID === b).sort((a, b) => {
      const nameA = a.name.toLowerCase(); // ignore upper and lowercase
      const nameB = b.name.toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }, [accounts, wizardData]);

  const getText = (et) => {
    const verb = et.isNew && !et.hasETMatch ? "created" : "updated";

    return `Expense type will be ${verb} in Center`;
  };

  const cols = [
    {
      title: "Account name",
      dataIndex: "name",
      render: (val, rec) => (
        <OverlineLabelStyled
          label={<NavyBoldLabel data-testid="account-name-cell">{val}</NavyBoldLabel>}
          text={getText(rec)}
          styleText={{ fontSize: "0.75rem", fontWeight: 400 }}
        />
      ),
    },
    {
      title: "Code",
      dataIndex: "code",
    },
    {
      title: "Detail type",
      dataIndex: "type",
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
        Center creates an expense type for each of your {connector.shortName} account. Review the
        list and start import to begin.
      </SubTitle>
      <TableStyled
        id={tableId}
        dataSource={dataSource}
        columns={cols}
        rowKey="ID"
        title="Expense types"
        emptyStateParams={{ description: "No expense types to import" }}
      />
    </>
  );
};

ERPReviewImportAccountsStep.propTypes = {
  accounts: PropTypes.array,
  data: PropTypes.object,
  connector: PropTypes.object.isRequired,
};

export default ERPReviewImportAccountsStep;
