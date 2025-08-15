import PropTypes from "prop-types";

import { Notifier } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";
import * as Routes from "../../utils/routes";
import GeneralLedgerCreateForm from "./GeneralLedgerCreateForm";

const GeneralLedgerCreatePage = (props) => {
  const { history } = props;

  const handleSaveComplete = () => {
    Notifier.notification({
      key: "create-gl-account-success",
      type: "success",
      message: "Create new general ledger account",
      description: "New general ledger account type created successfully.",
    });
    history.replace(Routes.GENERAL_LEDGER);
  };

  const handleSaveError = () => {
    Notifier.notification({
      key: "create-gl-account-error",
      type: "error",
      message: "Create new general ledger account",
      description: "Failed to create new general ledger account. Please try again.",
    });
  };

  const handleCancel = () => {
    history.replace(Routes.GENERAL_LEDGER);
  };

  return (
    <>
      <PageTitle
        goBack={() => history.replace(Routes.GENERAL_LEDGER)}
        goBackTitle="General Ledger Accounts"
      >
        Add new GL account
      </PageTitle>
      <GeneralLedgerCreateForm
        onSaveComplete={handleSaveComplete}
        onSaveError={handleSaveError}
        onCancel={handleCancel}
      />
    </>
  );
};

GeneralLedgerCreatePage.propTypes = {
  history: PropTypes.object,
};

export default GeneralLedgerCreatePage;
