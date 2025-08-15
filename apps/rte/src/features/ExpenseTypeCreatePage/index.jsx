import { useMemo } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Notifier, Skeleton } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";
import * as Routes from "../../utils/routes";
import ExpenseTypeCreateForm from "./ExpenseTypeCreateForm";
import skeletonProps from "./skeleton";

export const GET_PAGE_CONTEXT = gql`
  {
    generalLedgerAccounts(limit: -1) {
      items {
        ID
        name
        code
        glAccount @client
      }
    }
    expenseFields {
      ID
      property
    }
  }
`;

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const ExpenseTypeCreatePage = (props) => {
  const { history } = props;
  const { data, loading } = useQuery(GET_PAGE_CONTEXT);

  const expenseTypeField = useMemo(
    () => data?.expenseFields?.find((item) => item.property === "expenseTypeID"),
    [data],
  );

  const handleSaveComplete = () => {
    Notifier.notification({
      key: "create-expense-type-success",
      type: "success",
      message: "Create new expense type",
      description: "New expense type created successfully.",
    });
    history.replace(Routes.EXPENSE_TYPES);
  };

  const handleSaveError = () => {
    Notifier.notification({
      key: "create-expense-type-error",
      type: "error",
      message: "Create new expense type",
      description: "Failed to create new expense type. Please try again.",
    });
  };

  const handleCancel = () => {
    history.replace(Routes.EXPENSE_TYPES);
  };

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      <PageTitle goBack={() => history.replace(Routes.EXPENSE_TYPES)} goBackTitle="Expense Types">
        Create new expense type
      </PageTitle>
      <ExpenseTypeCreateForm
        glCodes={data?.generalLedgerAccounts?.items}
        expenseTypeID={expenseTypeField?.ID}
        onSaveComplete={handleSaveComplete}
        onSaveError={handleSaveError}
        onCancel={handleCancel}
      />
    </SkeletonStyled>
  );
};

ExpenseTypeCreatePage.propTypes = {
  history: PropTypes.object,
};

export default ExpenseTypeCreatePage;
