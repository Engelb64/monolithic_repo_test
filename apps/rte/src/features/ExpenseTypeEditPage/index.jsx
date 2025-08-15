import { useState } from "react";
import { withApollo } from "@apollo/react-hoc";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Notifier, Skeleton } from "@core/ui-legacy";

import { useExpenseType } from "../../common/useExpenseTypes";
import ComponentError from "../../components/ComponentError";
import DeactivateExpenseTypeModal from "../../components/DeactivationExpenseTypeModal";
import PageTitle from "../../components/PageTitle";
import * as Routes from "../../utils/routes";
import ExpenseTypeEditForm from "./ExpenseTypeEditForm";
import skeletonProps from "./skeleton";

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const ExpenseTypeEditPage = (props) => {
  const { history, match, client } = props;
  const { expenseTypeValue, loading, error, generalLedgerAccounts, expenseTypeFieldID } =
    useExpenseType({ listItemID: match.params.id });
  const [showDeactivateETModal, setShowDeactivateETModal] = useState(false);

  if (error) return <ComponentError size="large" />;

  const handleSaveComplete = () => {
    Notifier.notification({
      type: "success",
      message: "Edit expense type",
      description: "Expense type updated successfully.",
    });
    history.replace(Routes.EXPENSE_TYPES);
  };

  const handleSaveError = () => {
    Notifier.notification({
      type: "error",
      message: "Edit expense type",
      description: "Failed to update expense type. Please try again.",
    });
  };

  const handleCancel = () => {
    history.replace(Routes.EXPENSE_TYPES);
  };

  const handleDeactivateExpenseType = () => {
    setShowDeactivateETModal(false);
    history.replace(Routes.EXPENSE_TYPES);
  };

  const handleReactivationComplete = () => {
    const rootQuery = client.store.cache.data.data.ROOT_QUERY;
    try {
      delete rootQuery.expenseTypes;
    } catch (e) {
      console.error(e);
    }
    Notifier.notification({
      type: "success",
      message: "Expense type reactivated",
      description: `${expenseTypeValue?.name} expense type reactivated successfully.`,
    });
  };

  const handleReactivationError = () => {
    Notifier.notification({
      type: "error",
      message: "Error",
      description:
        "We have encountered an issue reactivating this expense type, please contact Center Support at support@getcenter.com.",
    });
  };

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      <PageTitle goBack={() => history.replace(Routes.EXPENSE_TYPES)} goBackTitle="Expense Types">
        Edit expense type
      </PageTitle>
      <ExpenseTypeEditForm
        expenseType={expenseTypeValue}
        glCodes={generalLedgerAccounts && generalLedgerAccounts.items}
        onSaveComplete={handleSaveComplete}
        onSaveError={handleSaveError}
        onCancel={handleCancel}
        onReactivateComplete={handleReactivationComplete}
        onReactivateError={handleReactivationError}
        onDeactivate={() => setShowDeactivateETModal(true)}
        expenseTypeFieldID={expenseTypeFieldID}
      />
      {showDeactivateETModal && (
        <DeactivateExpenseTypeModal
          id={expenseTypeValue?.ID}
          name={expenseTypeValue?.name}
          onClose={() => setShowDeactivateETModal(false)}
          onDeactivate={handleDeactivateExpenseType}
          expenseTypeFieldID={expenseTypeFieldID}
        />
      )}
    </SkeletonStyled>
  );
};

ExpenseTypeEditPage.propTypes = {
  history: PropTypes.object,
  match: PropTypes.object,
  client: PropTypes.object,
};

export default withApollo(ExpenseTypeEditPage);
