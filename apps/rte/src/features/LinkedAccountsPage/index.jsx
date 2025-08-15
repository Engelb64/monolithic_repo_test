import { PureComponent } from "react";
import PropTypes from "prop-types";

import { Button, Notifier } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";
import * as Routes from "../../utils/routes";
import CreateBankAccountModal from "./CreateBankAccountModal";
import LinkedAccountsList from "./LinkedAccountsList";
import RemoveBankAccountModal from "./RemoveBankAccountModal";
import VerifyBankAccountModal from "./VerifyBankAccountModal";
import VerifyFailedBankAccountModal from "./VerifyFailedBankAccountModal";

const Actions = {
  verifyFailed: "verifyFailed",
  create: "create",
  verify: "verify",
  remove: "remove",
};

class LinkedAccountsPage extends PureComponent {
  state = {
    selectedAccount: null,
    action: null,
  };

  handleCreateBankAccountSuccess = (data) => {
    this.toggleModal();
    Notifier.notification({
      type: "success",
      message: "Bank Account Added",
      description: `"${data.createBankAccount.nickname}" has been added as a linked account. To complete the process, verify the microtransfer amounts in 1-3 business days.`,
      duration: 0,
    });
  };

  handleBankAccountVerificationSuccess = (bankName) => {
    this.toggleModal();
    Notifier.notification({
      type: "success",
      message: "Bank Account Verified",
      description: `"${bankName}" has been verified and is now linked to available on CenterCard.`,
    });
  };

  handleBankAccountVerificationUnsuccessful = () => {
    this.toggleModal(null, Actions.verifyFailed);
  };

  getActions = () => [
    <Button
      id="add-bank-account-btn"
      key="add-bank-account-btn"
      type="primary"
      icon="plus"
      size="large"
      onClick={() => this.toggleModal(null, Actions.create)}
    >
      Add a bank account
    </Button>,
  ];

  toggleModal = (account = null, action = "") => {
    this.setState({ selectedAccount: account, action });
  };

  render() {
    const { history } = this.props;

    const { selectedAccount, action } = this.state;

    const showRemoveAccountModal = selectedAccount && action === Actions.remove;
    const showCreateAccountModal = !selectedAccount && action === Actions.create;
    const showVerifyAccountModal = selectedAccount && action === Actions.verify;
    const showVerifyFailedModal = action === Actions.verifyFailed;

    return (
      <>
        <PageTitle
          goBack={() => history.replace(Routes.CENTERACCOUNT_SUMMARY)}
          goBackTitle="Summary"
          actions={this.getActions()}
        >
          Linked Accounts
        </PageTitle>
        <LinkedAccountsList onAccountAction={this.toggleModal} />
        {showRemoveAccountModal && (
          <RemoveBankAccountModal
            bankAccount={selectedAccount}
            onCancel={this.toggleModal}
            onOk={this.toggleModal}
          />
        )}
        {showCreateAccountModal && (
          <CreateBankAccountModal
            onCancel={this.toggleModal}
            onOk={this.handleCreateBankAccountSuccess}
          />
        )}
        {showVerifyAccountModal && (
          <VerifyBankAccountModal
            bankAccount={selectedAccount}
            onCancel={this.toggleModal}
            onOk={() => this.handleBankAccountVerificationSuccess(selectedAccount.nickname)}
            onError={this.handleBankAccountVerificationUnsuccessful}
          />
        )}
        {showVerifyFailedModal && (
          <VerifyFailedBankAccountModal
            onOk={this.toggleModal}
            okText="Close"
            cancelButtonProps={{ style: { display: "none" } }}
          />
        )}
      </>
    );
  }
}

LinkedAccountsPage.propTypes = {
  history: PropTypes.object,
};

export default LinkedAccountsPage;
