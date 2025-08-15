import gql from "graphql-tag";
import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { Alert, Form, Input, Modal } from "@core/ui-legacy";

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const CreateBankAccountModal = ({ form, onOk, ...otherProps }) => {
  const handleCreateAccount = (createBankAccount) => {
    form.validateFields((err, values) => {
      // eslint-disable-next-line no-param-reassign
      values.type = "checking";
      if (!err) {
        createBankAccount({ variables: { input: values } });
      }
    });
  };

  CreateBankAccountModal.fragments = {
    bankAccount: gql`
      fragment BankAccountFragment on BankAccount {
        ID
        accountNumber
        nickname
        routingNumber
        verification
        autoDepositEnabled
      }
    `,
  };

  const CREATE_BANK_ACCOUNTS = gql`
    mutation createBankAccount($input: BankAccountInput!) {
      createBankAccount(input: $input) {
        ...BankAccountFragment
      }
    }
    ${CreateBankAccountModal.fragments.bankAccount}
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

  return (
    <Mutation
      mutation={CREATE_BANK_ACCOUNTS}
      update={(proxy, { data: { createBankAccount } }) => {
        const result = proxy.readQuery({ query: GET_BANK_ACCOUNTS });
        result.bankAccounts.push(createBankAccount);
        proxy.writeQuery({
          query: GET_BANK_ACCOUNTS,
          data: { bankAccounts: result.bankAccounts },
        });
      }}
      onCompleted={(data) => {
        if (onOk) onOk(data);
      }}
    >
      {(createBankAccount, { loading, error }) => (
        <Modal
          {...otherProps}
          visible
          title="Add a bank account"
          okText="Add Bank Account"
          onOk={() => handleCreateAccount(createBankAccount)}
          okButtonProps={{ type: "primary", loading }}
          cancelButtonProps={{ type: "cancel" }}
        >
          <>
            <p>
              {`Enter your bank account's information to link the account via microtransfer verification.`}
            </p>
            {error && <AlertStyled message={error.message} type="error" showIcon />}
            <Form hideRequiredMark>
              <Form.Field
                as={Input}
                options={{
                  id: "nickname",
                  rules: [
                    {
                      required: true,
                      message: "Please enter a nickname",
                    },
                  ],
                }}
                item={{
                  label: "Nickname",
                  form,
                }}
                element={{
                  name: "nickname",
                  size: "large",
                  autoFocus: true,
                }}
              />
              <span data-private>
                <Form.Field
                  as={Input}
                  options={{
                    id: "accountNumber",
                    rules: [
                      {
                        required: true,
                        message: "Please enter the account number",
                      },
                      {
                        pattern: /^[0-9]+$/g,
                        message: "Account number must only consist of numerals",
                      },
                    ],
                  }}
                  item={{
                    label: "Account Number",
                    form,
                  }}
                  element={{
                    name: "accountNumber",
                    size: "large",
                    type: "number",
                    placeholder: "#",
                  }}
                />
              </span>
              <span data-private>
                <Form.Field
                  as={Input}
                  options={{
                    id: "routingNumber",
                    rules: [
                      {
                        required: true,
                        message: "Please enter the routing number",
                      },
                      {
                        pattern: /^[0-9]+$/g,
                        message: "Routing number must only consist of numerals",
                      },
                    ],
                  }}
                  item={{
                    label: "Routing Number",
                    form,
                  }}
                  element={{
                    name: "routingNumber",
                    size: "large",
                    type: "number",
                    placeholder: "#",
                  }}
                />
              </span>
            </Form>
          </>
        </Modal>
      )}
    </Mutation>
  );
};

CreateBankAccountModal.propTypes = {
  onOk: PropTypes.func,
  form: PropTypes.object,
};

export default Form.create()(CreateBankAccountModal);
