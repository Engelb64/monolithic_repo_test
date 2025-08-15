import filter from "lodash/filter";
import PropTypes from "prop-types";
import { Query } from "react-apollo";
import styled from "styled-components";

import { Alert, Button, Form, InputCurrencyNumber, Select, Wizard } from "@core/ui-legacy";

import { GET_BANK_ACCOUNTS } from "../../../services/graphql/queries";

const { Option } = Select;
const { DialogFooter } = Wizard;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const ManualDepositForm = ({ form, nextStep, onCancel, ...rest }) => {
  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((err, values) => {
      if (!err) {
        nextStep(values);
      }
    });
  };

  const getBankAccountOptions = (bankAccounts) => {
    const verifiedBankAccounts = filter(
      bankAccounts,
      (account) => account.verification === "microTransfersVerified",
    );
    return verifiedBankAccounts.map((account) => (
      <Option key={account.ID} title={account.nickname}>
        {account.nickname}
      </Option>
    ));
  };

  const handleInputValidation = (rule, value, callback) => {
    if (!value || value < 1 || value > 250000) {
      callback("Please enter an amount between $1 and $250,000.");
    }
    callback();
  };

  const initialAmount = rest.data && rest.data.amount;
  const initialAccount = rest.data && rest.data.account;

  return (
    <>
      <p>
        Enter the amount you would like to transfer to your Center account from an external bank
        account.
      </p>
      <Query query={GET_BANK_ACCOUNTS} fetchPolicy="cache-and-network">
        {({ loading, error, data = {} }) => (
          <>
            {error && (
              <AlertStyled
                message="Failed to get bank accounts. Please reaload the dialog."
                type="error"
                showIcon
              />
            )}
            <Form onSubmit={handleSubmit} hideRequiredMark>
              <Form.Field
                as={InputCurrencyNumber}
                options={{
                  id: "amount",
                  initialValue: initialAmount,
                  rules: [
                    {
                      validator: handleInputValidation,
                    },
                  ],
                }}
                item={{
                  label: "Amount",
                  form,
                }}
                element={{
                  name: "amount",
                  size: "large",
                  autoFocus: true,
                  placeholder: "$0.00",
                }}
              />
              <Form.Field
                as={Select}
                options={{
                  id: "account",
                  initialValue: initialAccount,
                  rules: [
                    {
                      required: true,
                      message: "Please choose an account.",
                    },
                  ],
                }}
                item={{
                  label: "Account to transfer from",
                  form,
                }}
                element={{
                  name: "account",
                  size: "large",
                  placeholder: "Choose an account",
                  loading,
                  labelInValue: true,
                  children:
                    data && data.bankAccounts ? getBankAccountOptions(data.bankAccounts) : [],
                }}
              />
              <DialogFooter
                items={[
                  <Button id="cancel-btn" key="cancel-btn" type="cancel" onClick={onCancel}>
                    Cancel
                  </Button>,
                  <Button id="next-btn" key="next-btn" htmlType="submit" type="primary">
                    Next
                  </Button>,
                ]}
              />
            </Form>
          </>
        )}
      </Query>
    </>
  );
};

ManualDepositForm.propTypes = {
  form: PropTypes.object,
  nextStep: PropTypes.func,
  onCancel: PropTypes.func,
};

export default Form.create()(ManualDepositForm);
