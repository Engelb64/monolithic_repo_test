import { useState } from "react";
import gql from "graphql-tag";
import { get } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button, Form } from "@core/ui-legacy";

import GeneralLedgerPageForm from "../../components/Forms/GeneralLedgerPageForm";

export const UPDATE_GENERAL_LEDGER_ACCOUNT = gql`
  mutation updateGeneralLedgerAccount($id: ID!, $input: GeneralLedgerAccountInput!) {
    updateGeneralLedgerAccount(id: $id, input: $input) {
      ID
      name
      code
      connectorID
      connectorTypeCode
    }
  }
`;

const GeneralLedgerEditForm = ({ form, gl, onSaveComplete, onSaveError, onCancel }) => {
  const [updateGeneralLedgerAccount, { loading }] = useMutation(UPDATE_GENERAL_LEDGER_ACCOUNT);

  const [validationError, setValidationError] = useState(null);

  const handleUpdateGeneralLedger = (input) => {
    const glInput = {
      ...input,
      externalID: gl.externalID,
      connectorID: gl.connectorID,
      connectorTypeCode: gl.connectorTypeCode,
    };
    const mutationParams = {
      variables: { id: gl.ID, input: glInput },
    };
    updateGeneralLedgerAccount(mutationParams)
      .then(() => {
        if (onSaveComplete) onSaveComplete();
      })
      .catch((error) => {
        const nameAlreadyExists = error.message.includes(`already exists`);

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
      id="update-gl-account-btn"
      data-testid="update-gl-account-btn"
      key="update-gl-account-btn"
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
      onSave={handleUpdateGeneralLedger}
      validationError={validationError}
      setValidationError={setValidationError}
    />
  );
};

GeneralLedgerEditForm.propTypes = {
  form: PropTypes.object,
  gl: PropTypes.object,
  onSaveComplete: PropTypes.func,
  onSaveError: PropTypes.func,
  onCancel: PropTypes.func,
};

export default Form.create({
  mapPropsToFields: (props) => {
    const formData = {};
    const { gl } = props;
    const name = get(gl, "name", null);
    const code = get(gl, "code", null);

    formData.name = Form.createFormField({ value: name });
    formData.code = Form.createFormField({ value: code });
    return formData;
  },
})(GeneralLedgerEditForm);
