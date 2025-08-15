import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Form, Modal } from "@core/ui-legacy";

import { GET_ERP_CONNECTORS } from "../../services/graphql/queries";
import { ExtractGQLErrorMessage } from "../../utils/erp";
import { AlertStyled } from "../IntegrationsSetupPage/ERPDisconnect";
import AuthenticationForm from "./AuthenticationForm";
import { CREATE_ERP_CREDENTIALS } from "./ERPConnectorModal";

const ERPConnectorUpdateModal = ({
  form,
  connector,
  onClose,
  showModal,
  onSuccess,
  formData,
  loadingFormFields,
  errorLoadingFormFields,
}) => {
  const options = {
    awaitRefetchQueries: true,
    refetchQueries: [
      {
        query: GET_ERP_CONNECTORS,
      },
    ],
  };
  const [createCredentials, { loading: updatingInProgress, error: updateCredentialsError }] =
    useMutation(CREATE_ERP_CREDENTIALS, options);

  const handleSubmit = () => {
    form.validateFields(async (errs, values) => {
      if (isEmpty(errs)) {
        try {
          await createCredentials({
            variables: {
              input: {
                ID: connector.ID,
                connectorType: connector.type,
                credentials: JSON.stringify(values),
                forCenter: false,
                isUpdate: true,
              },
            },
          });
          onSuccess();
        } catch {
          // We just need to ignore this error.
        }
      }
    });
  };
  return (
    <Modal
      visible={showModal}
      centered
      title={`Update ${connector.name} credentials`}
      okText={`Update connection ${connector.shortName}`}
      onOk={handleSubmit}
      onCancel={onClose}
      cancelButtonProps={{ type: "cancel" }}
      okButtonProps={errorLoadingFormFields ? { style: { display: "none" } } : {}}
    >
      {updateCredentialsError && (
        <AlertStyled
          message={<ExtractGQLErrorMessage error={updateCredentialsError} />}
          type="error"
          showIcon
        />
      )}
      {errorLoadingFormFields ? (
        <AlertStyled
          message="Oops! Something went wrong. Please try again."
          type="error"
          showIcon
        />
      ) : (
        <AuthenticationForm
          form={form}
          loading={updatingInProgress || loadingFormFields}
          data={formData && formData.erpAuthenticationForm}
        />
      )}
    </Modal>
  );
};

ERPConnectorUpdateModal.propTypes = {
  connector: PropTypes.object.isRequired,
  form: PropTypes.object,
  onClose: PropTypes.func,
  showModal: PropTypes.bool,
  onSuccess: PropTypes.func,
  formData: PropTypes.object,
  loadingFormFields: PropTypes.bool,
  errorLoadingFormFields: PropTypes.object,
};

export default Form.create()(ERPConnectorUpdateModal);
