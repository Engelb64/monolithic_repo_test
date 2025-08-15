import { useEffect, useState } from "react";
import gql from "graphql-tag";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import { useLazyQuery, useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Alert, Form, Modal } from "@core/ui-legacy";

import { GET_ERP_AUTH_URL } from "../../services/graphql/queries";
import { ExtractGQLErrorMessage, isExternalAuth } from "../../utils/erp";
import { constructRoute, INTEGRATIONS_SETUP } from "../../utils/routes";
import AuthenticationForm from "./AuthenticationForm";
import { GET_ERP_AUTH_FORM } from "./ERPConnectorModal";

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const WarnBody = styled.div`
  margin-bottom: 1.25rem;
`;

export const CREATE_ERP_CONNECTION = gql`
  mutation createErpConnection($input: ERPConnectionInput!) {
    createErpConnection(input: $input) {
      ID
      connected
      type
    }
  }
`;

export const CREATE_ERP_CREDENTIALS = gql`
  mutation createErpCredentials($input: ERPCredentialsInput!) {
    createErpCredentials(input: $input) {
      ID
      type
    }
  }
`;

const ERPConnectorForCenterModal = ({ existingConnector, connector, form, onClose, isUpdate }) => {
  const externalAuth = isExternalAuth(connector.type);
  const [connectionError, setConnectionError] = useState(null);
  const {
    data: urlData,
    loading: urlLoading,
    error: urlError,
  } = useQuery(GET_ERP_AUTH_URL, {
    skip: !externalAuth,
    variables: {
      url: `${window.location.origin}${constructRoute(INTEGRATIONS_SETUP, {
        erpType: connector.type,
      })}`,
      connectorType: connector.type,
    },
  });

  const [getForm, { data: formData, loading: formLoading, error: formError }] = useLazyQuery(
    GET_ERP_AUTH_FORM,
    {
      variables: {
        connectorType: connector.type,
        forCenter: true,
        isUpdate,
      },
    },
  );

  const [createCredentials, { loading: credentialsLoading, error: createCredentialsError }] =
    useMutation(CREATE_ERP_CREDENTIALS);

  const [createConnection, { loading: connectionLoading, error: createErpConnectionError }] =
    useMutation(CREATE_ERP_CONNECTION, {
      onCompleted: getForm,
    });

  useEffect(() => {
    if (!existingConnector && !isExternalAuth(connector.type)) {
      createConnection({
        variables: {
          input: {
            ID: connector.ID,
            connectorType: connector.type,
          },
        },
      }).catch((err) => {
        setConnectionError(err);
      });
    }
  }, [existingConnector, createConnection, connector.ID, connector.type]);

  const error = formError || urlError || connectionError || createErpConnectionError;

  const isSubmitLoading = formLoading || urlLoading || credentialsLoading || connectionLoading;

  const handleSubmit = () => {
    if (!externalAuth) {
      form.validateFields(async (errs, values) => {
        if (isEmpty(errs)) {
          try {
            await createCredentials({
              variables: {
                input: {
                  ID: connector.ID,
                  connectorType: connector.type,
                  credentials: JSON.stringify(values),
                  forCenter: true,
                  isUpdate,
                },
              },
            });

            onClose(true);
          } catch {
            // We just need to swallow this error.
          }
        }
      });
    }
  };

  if (existingConnector) {
    return (
      <Modal
        visible
        centered
        title={`${connector.name} setup is disabled`}
        onOk={() => onClose(false)}
        okButtonProps={{ style: { width: "6.25rem" } }}
        cancelButtonProps={{ style: { display: "none" } }}
      >
        <WarnBody>
          {`${existingConnector.name} is currently connected. To setup ${connector.name} first disconnect ${existingConnector.name}.`}
        </WarnBody>
      </Modal>
    );
  }
  return (
    <Modal
      visible
      centered
      title="Enter your Center API credentials"
      okText="Next"
      onOk={handleSubmit}
      onCancel={() => onClose(false)}
      okButtonProps={{
        id: "erp-connect-forcenter-btn",
        "data-testid": "erp-connect-forcenter-btn",
        loading: isSubmitLoading,
        href: externalAuth && urlData ? urlData.authorizationURL.URL : undefined,
      }}
      cancelButtonProps={{ type: "cancel" }}
    >
      {error && (
        <AlertStyled
          message="Oops! Something went wrong. Please try again."
          type="error"
          showIcon
        />
      )}
      {createCredentialsError && (
        <AlertStyled
          message={<ExtractGQLErrorMessage error={createCredentialsError} />}
          type="error"
          showIcon
        />
      )}
      <p>
        Your Center API credentials are needed to sync with your ERP. Enter the Center username and
        password below.
      </p>
      <AuthenticationForm
        form={form}
        onSubmit={handleSubmit}
        loading={formLoading}
        data={formData && formData.erpAuthenticationForm}
      />
    </Modal>
  );
};

ERPConnectorForCenterModal.propTypes = {
  existingConnector: PropTypes.object,
  connector: PropTypes.object.isRequired,
  form: PropTypes.object,
  onClose: PropTypes.func,
  isUpdate: PropTypes.bool,
};

export default Form.create()(ERPConnectorForCenterModal);
