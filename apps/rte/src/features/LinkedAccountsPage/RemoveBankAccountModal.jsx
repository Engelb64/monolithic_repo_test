import gql from "graphql-tag";
import _filter from "lodash/filter";
import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { Alert, Modal } from "@core/ui-legacy";

const DELETE_BANK_ACCOUNTS = gql`
  mutation deleteBankAccount($id: ID!) {
    deleteBankAccount(id: $id) {
      ID
    }
  }
`;

const GET_BANK_ACCOUNTS = gql`
  query bankAccounts($orgId: ID) {
    bankAccounts(orgId: $orgId) {
      ID
      nickname
      accountNumber
      autoDepositEnabled
      verification
    }
  }
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const RemoveBankAccountModal = ({ bankAccount, onOk, ...otherProps }) => {
  const handleRemoveAccount = (deleteBankAccount) => {
    deleteBankAccount({ variables: { id: bankAccount.ID } });
  };

  return (
    <Mutation
      mutation={DELETE_BANK_ACCOUNTS}
      update={(proxy) => {
        if (onOk) onOk();
        const data = proxy.readQuery({ query: GET_BANK_ACCOUNTS });
        const result = _filter(data.bankAccounts, (b) => b.ID !== bankAccount.ID);
        proxy.writeQuery({
          query: GET_BANK_ACCOUNTS,
          data: { bankAccounts: result },
        });
      }}
    >
      {(deleteBankAccount, { loading, error }) => (
        <Modal
          {...otherProps}
          visible
          title="Remove Account"
          okText="Remove Account"
          onOk={() => handleRemoveAccount(deleteBankAccount)}
          okButtonProps={{ type: "danger", loading }}
          cancelButtonProps={{ type: "cancel" }}
        >
          <>
            {error && (
              <AlertStyled
                message={`${bankAccount.nickname} could not be deleted.`}
                type="error"
                showIcon
              />
            )}
            <p>
              Would you like to remove and unlink the account {bankAccount.nickname} from
              CenterCard?
            </p>
          </>
        </Modal>
      )}
    </Mutation>
  );
};

RemoveBankAccountModal.propTypes = {
  bankAccount: PropTypes.object.isRequired,
  onOk: PropTypes.func,
};

export default RemoveBankAccountModal;
