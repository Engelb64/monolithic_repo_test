import { useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button, Form } from "@core/ui-legacy";

import GeneralLedgerPageForm from "../../components/Forms/GeneralLedgerPageForm";
import { GET_GENERAL_LEDGER } from "../../services/graphql/queries";

export const CREATE_GENERAL_LEDGER_ACCOUNT = gql`
  mutation createGeneralLedgerAccount($input: GeneralLedgerAccountInput!) {
    createGeneralLedgerAccount(input: $input) {
      ID
      name
      code
    }
  }
`;

const GeneralLedgerCreateForm = ({ form, onSaveComplete, onSaveError, onCancel }) => {
  const [createGeneralLedgerAccount, { loading }] = useMutation(CREATE_GENERAL_LEDGER_ACCOUNT);

  const [validationError, setValidationError] = useState(null);

  const handleCreateGL = (input) => {
    const mutationParams = {
      variables: { input },
      update: (proxy, { data: { createGeneralLedgerAccount: newGL } }) => {
        try {
          const result = proxy.readQuery({
            query: GET_GENERAL_LEDGER,
          });
          if (result.generalLedgerAccounts && !result.generalLedgerAccounts.items) {
            result.generalLedgerAccounts.items = [];
          }
          result.generalLedgerAccounts.items.push(newGL);
          proxy.writeQuery({
            query: GET_GENERAL_LEDGER,
            data: { ...result },
          });
        } catch (error) {
          console.error(error);
        }
      },
    };
    createGeneralLedgerAccount(mutationParams)
      .then(() => {
        if (onSaveComplete) onSaveComplete();
      })
      .catch((err) => {
        const nameAlreadyExists = err.message.includes(`General Ledger account already exists`);

        if (nameAlreadyExists) {
          setValidationError(`The "${input.code}" GL account already exists`);
        }
        if (!nameAlreadyExists && onSaveError) onSaveError();
      });
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    }
  };

  const getActions = () => [
    <Button
      id="cancel-btn"
      data-testid="cancel-btn"
      key="cancel-btn"
      type="cancel"
      size="large"
      onClick={handleCancel}
    >
      Cancel
    </Button>,
    <Button
      id="create-new-gl-account-btn"
      data-testid="create-new-gl-account-btn"
      key="create-new-gl-account-btn"
      type="primary"
      size="large"
      loading={loading}
      htmlType="submit"
    >
      Save
    </Button>,
  ];

  return (
    <GeneralLedgerPageForm
      form={form}
      actions={getActions()}
      onSave={handleCreateGL}
      validationError={validationError}
      setValidationError={setValidationError}
    />
  );
};

GeneralLedgerCreateForm.propTypes = {
  form: PropTypes.object,
  onSaveComplete: PropTypes.func,
  onSaveError: PropTypes.func,
  onCancel: PropTypes.func,
};

export default Form.create({})(GeneralLedgerCreateForm);
