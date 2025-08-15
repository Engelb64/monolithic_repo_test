import PropTypes from "prop-types";

import { Notifier } from "@core/ui-legacy";

import ExpenseFieldContext from "../../common/ExpenseFieldContext";
import PageTitle from "../../components/PageTitle";
import * as Routes from "../../utils/routes";
import ExpenseFieldsCreateForm from "./ExpenseFieldsCreateForm";

const ExpenseFieldsCreatePage = ({ history }) => {
  const handleCancel = () => {
    history.replace(Routes.EXPENSE_FIELDS);
  };

  const handleSaveComplete = () => {
    Notifier.notification({
      type: "success",
      message: "Create new expense field",
      description: "New expense field created successfully.",
    });
    history.replace(Routes.EXPENSE_FIELDS);
  };

  const handleSaveError = () => {
    Notifier.notification({
      type: "error",
      message: "Create new expense field",
      description: "Failed to create expense field. Please try again.",
    });
  };

  return (
    <ExpenseFieldContext.Provider value={{ actionsRef: null }}>
      <PageTitle goBack={() => history.replace(Routes.EXPENSE_FIELDS)} goBackTitle="Expense Fields">
        New expense field
      </PageTitle>
      <ExpenseFieldsCreateForm
        onCancel={handleCancel}
        onSaveError={handleSaveError}
        onSaveComplete={handleSaveComplete}
      />
    </ExpenseFieldContext.Provider>
  );
};

ExpenseFieldsCreatePage.propTypes = {
  history: PropTypes.object,
};

export default ExpenseFieldsCreatePage;
