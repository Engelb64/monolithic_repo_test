import _filter from "lodash/filter";
import PropTypes from "prop-types";
// import gql from 'graphql-tag';
// import { useQuery, useMutation } from 'react-apollo';
import { useQuery } from "react-apollo";
import styled from "styled-components";

import { Alert, Button, Form, InputCurrencyNumber, Select, Wizard } from "@core/ui-legacy";
import { convertToDollars } from "@core/ui-legacy/utils";

// import Colors from '@core/ui-legacy/themes/colors';
// import SimpleButton from '../../../components/Link';
import {
  GET_BANK_ACCOUNTS,
  // GET_AUTO_DEPOSITS,
} from "../../../services/graphql/queries";

const { Option } = Select;
const { DialogFooter } = Wizard;

// const CANCEL_AUTO_DEPOSIT = gql`
//   mutation deleteAutoDepositToMFA($id: ID!) {
//     deleteAutoDepositToMFA(id: $id) {
//       ID
//     }
//   }
// `;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

// const DeleteBtn = styled(SimpleButton)`
//   color: ${Colors.danger_red} !important;
// `;

const AutoDepositForm = ({
  data: formData,
  form,
  newAutoDeposit,
  nextStep,
  onCancel,
  // onSuccess,
}) => {
  const {
    data = {},
    loading: isLoadingBankAccounts,
    error: getBankAccountsError,
  } = useQuery(GET_BANK_ACCOUNTS, {
    fetchPolicy: "cache-and-network",
  });
  // TODO: There is a bug in I2C that is preventing us from editing the auto-deposit so we are temporarly disabling
  // this feature and we are moving the Cancel button our of the modal so we only have Create/Cancel

  // const [
  //   deleteAutoDepositToMFA,
  //   { loading: isDeleting, error: deleteAutoDepositError },
  // ] = useMutation(CANCEL_AUTO_DEPOSIT, {
  //   variables: {
  //     id: !newAutoDeposit && formData.ID,
  //   },
  //   update: proxy => {
  //     const cachedAutoDeposits = proxy.readQuery({ query: GET_AUTO_DEPOSITS });
  //     const result = _filter(
  //       cachedAutoDeposits.autoDeposits,
  //       b => b.ID !== formData.ID,
  //     );
  //     proxy.writeQuery({
  //       query: GET_AUTO_DEPOSITS,
  //       data: { autoDeposits: result },
  //     });
  //   },
  // });

  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((err, values) => {
      if (!err) {
        const account = data.bankAccounts.find((a) => a.ID === values.fromBankAccountID);
        nextStep({
          id: formData && formData.ID,
          thresholdAmount: values.thresholdAmount,
          account: { key: account.ID, label: account.nickname },
        });
      }
    });
  };

  const getBankAccountOptions = (bankAccounts) => {
    const verifiedBankAccounts = _filter(
      bankAccounts,
      (account) => account.verification === "microTransfersVerified",
    );
    return verifiedBankAccounts.map((account) => (
      <Option key={account.ID} title={account.nickname}>
        {account.nickname}
      </Option>
    ));
  };

  // const handleDeleteAutoDeposit = e => {
  //   e.preventDefault();
  //   deleteAutoDepositToMFA().then(() => {
  //     if (onSuccess) {
  //       onSuccess(null, 'delete');
  //     }
  //   });
  // };

  const handleInputValidation = (rule, value, callback) => {
    if (!value || value < 1 || value > 1000000) {
      callback("Please enter an amount between $1 and $1,000,000.");
    }
    callback();
  };

  return (
    <>
      <p>
        Center will check the account balance daily and make a deposit to meet the target account
        balance if the account falls below it.
      </p>

      {/* {getBankAccountsError ||
        (deleteAutoDepositError && (
          <AlertStyled
            message="Oops! Something went wrong. Please try again."
            type="error"
            showIcon
          />
        ))} */}
      {getBankAccountsError && (
        <AlertStyled
          message="Oops! Something went wrong. Please try again."
          type="error"
          showIcon
        />
      )}
      <Form onSubmit={handleSubmit} hideRequiredMark>
        <Form.Field
          as={InputCurrencyNumber}
          options={{
            id: "thresholdAmount",
            rules: [
              {
                validator: handleInputValidation,
              },
            ],
          }}
          item={{
            label: "Target account balance",
            form,
          }}
          element={{
            size: "large",
            autoFocus: true,
          }}
        />
        <Form.Field
          as={Select}
          options={{
            id: "fromBankAccountID",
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
            size: "large",
            disabled: !newAutoDeposit,
            placeholder: "Choose an account",
            loading: isLoadingBankAccounts,
            children: data && data.bankAccounts ? getBankAccountOptions(data.bankAccounts) : [],
          }}
        />
        {/* {!newAutoDeposit && (
          <DeleteBtn
            id="delete-auto-deposit-btn"
            onClick={handleDeleteAutoDeposit}
            loading={isDeleting}
          >
            Cancel auto-deposit
          </DeleteBtn>
        )} */}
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
  );
};

AutoDepositForm.propTypes = {
  data: PropTypes.object,
  form: PropTypes.object,
  newAutoDeposit: PropTypes.bool,
  nextStep: PropTypes.func,
  onCancel: PropTypes.func,
};

export default Form.create({
  mapPropsToFields: ({ data }) => {
    const { thresholdAmount, fromBankAccountID } = data || {};
    const formData = {};
    formData.thresholdAmount = Form.createFormField({
      value: thresholdAmount && convertToDollars(thresholdAmount),
    });
    formData.fromBankAccountID = Form.createFormField({
      value: fromBankAccountID,
    });
    return formData;
  },
})(AutoDepositForm);
