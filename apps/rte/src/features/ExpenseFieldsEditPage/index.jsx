import { useEffect, useMemo, useState } from "react";
import { some, values } from "lodash";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";
import { Prompt } from "react-router-dom";
import styled from "styled-components";

import { Button, Modal, Notifier, Skeleton } from "@core/ui-legacy";

import ExpenseFieldContext from "../../common/ExpenseFieldContext";
import ComponentError from "../../components/ComponentError";
import skeletonProps from "../../components/Forms/skeleton";
import PageTitle from "../../components/PageTitle";
import { GET_EXPENSE_FIELD } from "../../services/graphql/queries";
import * as Routes from "../../utils/routes";
import DeactivateExpenseFieldModal from "./DeactivateExpenseFieldModal";
import ExpenseFieldsEditForm from "./ExpenseFieldsEditForm";

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const ExpenseFieldsEditPage = ({ history, match }) => {
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [showFieldChangesModal, setShowFieldChangesModal] = useState(false);
  const [isNavigationUnblocked, setIsNavigationUnblocked] = useState(false);
  const [fieldInputChanges, setFieldInputChanges] = useState({});
  const [lastLocation, setLastLocation] = useState(null);
  const [actionsRef, setActionsRef] = useState(null);

  useEffect(() => {
    if (isNavigationUnblocked && lastLocation) {
      history.replace(lastLocation.pathname);
    }
  }, [isNavigationUnblocked, history, lastLocation]);

  const {
    data = {},
    loading,
    error,
    refetch,
  } = useQuery(GET_EXPENSE_FIELD, {
    variables: { id: match.params.id, injectusers: true, insertlistitems: false },
    fetchPolicy: "network-only",
  });

  const expenseFieldContext = useMemo(() => ({ actionsRef }), [actionsRef]);

  if (error) return <ComponentError size="large" />;

  const { expenseField } = data || {};
  const { ID, name } = expenseField || {};
  const fieldHasChanges = some(values(fieldInputChanges), (v) => v !== null);

  const handleFieldInputChanges = (fieldChanges) => {
    setFieldInputChanges({
      ...fieldInputChanges,
      ...fieldChanges,
    });
  };

  const handleUnblockNavigation = () => {
    setIsNavigationUnblocked(true);
    setShowFieldChangesModal(false);
  };

  const handleBlockNavigation = (nextLocation) => {
    if (!isNavigationUnblocked) {
      setShowFieldChangesModal(true);
      setLastLocation(nextLocation);
      return false;
    }
    return true;
  };

  const handleCancel = () => {
    history.replace(Routes.EXPENSE_FIELDS);
  };

  const handleSaveComplete = () => {
    setIsNavigationUnblocked(true);
    Notifier.notification({
      type: "success",
      message: "Edit expense field",
      description: "Expense field updated successfully.",
    });
    history.replace(Routes.EXPENSE_FIELDS);
  };

  const handleSaveError = () => {
    Notifier.notification({
      type: "error",
      message: "Edit expense field",
      description: "Failed to update expense field. Please try again.",
    });
  };

  const handleDeactivate = () => {
    setIsNavigationUnblocked(true);
    handleCancel();
  };

  const getUnsavedChangesModal = () => [
    <Button
      ghost
      id="confirm-discard-changes-btn"
      key="discard-changes-btn"
      data-testid="confirm-discard-changes-btn"
      type="danger"
      onClick={handleUnblockNavigation}
    >
      Discard changes
    </Button>,
    <Button
      id="continue-editing-form"
      key="continue-editing-form"
      data-testid="continue-editing-form"
      type="primary"
      onClick={() => setShowFieldChangesModal(false)}
    >
      Continue editing
    </Button>,
  ];

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      <ExpenseFieldContext.Provider value={expenseFieldContext}>
        <div className="mb-12 flex justify-between">
          <PageTitle className="!mb-0" goBack={handleCancel} goBackTitle="Expense Fields">
            {name}
          </PageTitle>
          <div className="flex gap-2" ref={setActionsRef} />
        </div>
        <ExpenseFieldsEditForm
          onCancel={handleCancel}
          onSaveError={handleSaveError}
          onSaveComplete={handleSaveComplete}
          onFieldChanges={handleFieldInputChanges}
          onDeactivate={() => setShowDeactivateModal(true)}
          expenseField={expenseField}
          fieldHasChanges={fieldHasChanges}
          onUnblockNavigation={handleUnblockNavigation}
          expenseFieldRefetch={refetch}
        />
        {showDeactivateModal && (
          <DeactivateExpenseFieldModal
            id={ID}
            name={name}
            onClose={() => setShowDeactivateModal(false)}
            onDeactivate={handleDeactivate}
          />
        )}
        <Modal
          visible={showFieldChangesModal}
          width="35rem"
          title="Unsaved changes"
          footer={getUnsavedChangesModal()}
        >
          You have unsaved changes made to this page which will be lost if you navigate away. Would
          you like to continue editing?
        </Modal>
        <Prompt when={fieldHasChanges} message={handleBlockNavigation} />
      </ExpenseFieldContext.Provider>
    </SkeletonStyled>
  );
};

ExpenseFieldsEditPage.propTypes = {
  history: PropTypes.object,
  match: PropTypes.object,
};

export default ExpenseFieldsEditPage;
