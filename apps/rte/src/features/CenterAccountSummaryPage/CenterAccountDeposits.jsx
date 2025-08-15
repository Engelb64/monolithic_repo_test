import { useState } from "react";
import gql from "graphql-tag";
import { filter } from "lodash";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Button, Card, FormattedNumber, Heading, Notifier, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ComponentError from "../../components/ComponentError";
import SimpleButton from "../../components/Link";
import Section from "../../components/Section";
import { AUTO_DEPOSIT_FRAGMENT } from "../../services/graphql/fragments";
import { GET_AUTO_DEPOSITS } from "../../services/graphql/queries";
import AutoDepositWizardModal from "./AutoDeposit/AutoDepositWizardModal";
import ManualDepositWizardModal from "./ManualDeposit/ManualDepositWizardModal";

const GET_BANK_ACCOUNTS_AND_AUTO_DEPOSITS = gql`
  query getBankAccountsAndAutoDeposits($orgId: ID) {
    bankAccounts(orgId: $orgId) {
      ID
      nickname
      accountNumber
      verification
    }
    autoDeposits(orgId: $orgId) {
      ...AutoDepositFragment
    }
  }
  ${AUTO_DEPOSIT_FRAGMENT}
`;

const CANCEL_AUTO_DEPOSIT = gql`
  mutation deleteAutoDepositToMFA($id: ID!) {
    deleteAutoDepositToMFA(id: $id) {
      ID
    }
  }
`;

const CenterAccountActionButton = styled(Button)`
  max-width: 14.13rem !important;
`;

const TargetAccountBalance = styled(OverlineLabel)`
  padding: 0.875rem 0;
`;

const DeleteBtn = styled(SimpleButton)`
  color: ${Colors.danger_red} !important;
`;

const CenterAccountDeposits = () => {
  const [showAutoDepositWizard, setShowAutoDepositWizard] = useState(false);
  const [showManualDepositWizard, setShowManualDepositWizard] = useState(false);

  const { data = {}, loading, error } = useQuery(GET_BANK_ACCOUNTS_AND_AUTO_DEPOSITS);

  const autoDeposit =
    data.autoDeposits && data.autoDeposits.length > 0 ? data.autoDeposits[0] : null;

  const [deleteAutoDepositToMFA, { loading: isDeleting }] = useMutation(CANCEL_AUTO_DEPOSIT, {
    variables: {
      id: autoDeposit?.ID,
    },
    update: (proxy) => {
      const cachedAutoDeposits = proxy.readQuery({
        query: GET_AUTO_DEPOSITS,
      });
      const result = filter(cachedAutoDeposits.autoDeposits, (b) => b.ID !== autoDeposit.ID);
      proxy.writeQuery({
        query: GET_AUTO_DEPOSITS,
        data: { autoDeposits: result },
      });
    },
  });

  if (error) return <ComponentError />;

  const toggleManualDepositWizard = () => {
    setShowManualDepositWizard(!showManualDepositWizard);
  };

  const toggleAutoDepositWizard = (visible) => {
    setShowAutoDepositWizard(visible);
  };

  const handleDeleteAutoDeposit = (e) => {
    e.preventDefault();
    deleteAutoDepositToMFA().then(() => {
      handleOnAutoDepositSuccess(null, "delete");
    });
  };

  const handleOnManualDepositSuccess = (depositAmount) => {
    toggleManualDepositWizard();
    Notifier.notification({
      type: "success",
      message: "Deposit scheduled",
      description: (
        <>
          <FormattedNumber value={depositAmount} /> will be deposited.
        </>
      ),
    });
  };

  const handleOnAutoDepositSuccess = (depositAmount, operation) => {
    toggleAutoDepositWizard(false);
    // if we are creating a new auto-deposit
    let notification = {
      type: "success",
      message: "Auto-deposit enabled",
      description: (
        <>
          If the account balance is below the target of <FormattedNumber value={depositAmount} /> a
          deposit will be made.
          {/* <SimpleButton
            id="change-auto-deposit-setting"
            onClick={() => toggleAutoDepositWizard(true)}
          >
            Change this setting
          </SimpleButton> */}
        </>
      ),
    };
    // If we are editing an existing auto-deposit
    if (operation === "edit") {
      notification = {
        type: "success",
        message: "Changed Saved",
        description: "The changes to the auto-deposit settings have been saved.",
      };
    }
    // If we are deleting an existing auto-deposit
    if (operation === "delete") {
      notification = {
        type: "error",
        message: "Auto-deposit cancelled",
        description: "You may setup auto-deposit again at any time.",
      };
    }
    Notifier.notification(notification);
  };
  return (
    <>
      <Card title="Deposits" loading={loading}>
        <Section>
          <CenterAccountActionButton
            id="make-a-deposit-btn"
            type="primary"
            block
            size="large"
            onClick={toggleManualDepositWizard}
          >
            Make a Deposit
          </CenterAccountActionButton>
        </Section>

        {/* <SimpleButton id="auto-deposit-link" onClick={toggleAutoDepositWizard}>
          {autoDeposit ? 'Edit auto-deposit settings' : 'Setup auto-deposit'}
        </SimpleButton> */}
        {!autoDeposit && (
          <SimpleButton id="auto-deposit-link" onClick={toggleAutoDepositWizard}>
            Setup auto-deposit
          </SimpleButton>
        )}
        {autoDeposit && (
          <>
            <Heading as="h5">Auto Deposit Enabled</Heading>
            <TargetAccountBalance
              label="Target account balance"
              text={<FormattedNumber value={autoDeposit.thresholdAmount} />}
              styleLabel={{ fontSize: "0.75rem", color: Colors.monumental }}
            />
            <DeleteBtn
              id="delete-auto-deposit-btn"
              onClick={handleDeleteAutoDeposit}
              loading={isDeleting}
            >
              Cancel auto-deposit
            </DeleteBtn>
          </>
        )}
      </Card>
      {showAutoDepositWizard && (
        <AutoDepositWizardModal
          data={autoDeposit}
          onCancel={() => toggleAutoDepositWizard(false)}
          onSuccess={handleOnAutoDepositSuccess}
        />
      )}
      {showManualDepositWizard && (
        <ManualDepositWizardModal
          onCancel={toggleManualDepositWizard}
          onSuccess={handleOnManualDepositSuccess}
        />
      )}
    </>
  );
};

export default CenterAccountDeposits;
