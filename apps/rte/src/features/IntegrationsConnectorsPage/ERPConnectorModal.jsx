import { useContext, useEffect } from "react";
import gql from "graphql-tag";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import { useLazyQuery, useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Alert, Form, Modal } from "@core/ui-legacy";

import QuickbooksConnectImage from "../../assets/imgs/quickbooks-connect.svg?react";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import { GET_ERP_AUTH_URL, GET_ERP_CONNECTORS } from "../../services/graphql/queries";
import { isExternalAuth, isQuickbooks } from "../../utils/erp";
import { constructRoute, INTEGRATIONS_SETUP } from "../../utils/routes";
import AuthenticationForm from "./AuthenticationForm";

const QuickbooksConnectImageStyled = styled(QuickbooksConnectImage)`
  width: 100%;
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const WarnBody = styled.div`
  margin-bottom: 1.25rem;
`;

export const GET_ERP_AUTH_FORM = gql`
  query erpAuthenticationForm($connectorType: String!, $forCenter: Boolean!, $isUpdate: Boolean) {
    erpAuthenticationForm(
      connectorType: $connectorType
      forCenter: $forCenter
      isUpdate: $isUpdate
    ) {
      fields {
        label
        propertyName
        type
        minLength
        maxLength
        required
        passwordMustBeVerified
      }
    }
  }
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
      connected
      type
    }
  }
`;

const ERPConnectorModal = ({ existingConnector, connector, form, onClose, isUpdate }) => {
  const externalAuth = isExternalAuth(connector.type);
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
        forCenter: false,
        isUpdate,
      },
    },
  );

  const [createCredentials, { loading: credentialsLoading, error: createCredentialsError }] =
    useMutation(CREATE_ERP_CREDENTIALS, {
      awaitRefetchQueries: true,
      refetchQueries: [
        {
          query: GET_ERP_CONNECTORS,
        },
      ],
    });

  const { toggles } = useContext(AuthUserContext);

  useEffect(() => {
    if (!existingConnector && !isExternalAuth(connector.type)) {
      getForm();
    }
  }, [connector.type, existingConnector, getForm, toggles]);

  const error = formError || urlError;

  const isSubmitLoading = formLoading || urlLoading || credentialsLoading;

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
                  forCenter: false,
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
        okButtonProps={{ style: { width: "6.25rem" }, tabIndex: 0 }}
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
      title={`Connect Center to ${connector.name}`}
      okText={`Connect to ${connector.shortName}`}
      cancelText="No thanks"
      onOk={handleSubmit}
      onCancel={() => onClose(false)}
      okButtonProps={{
        id: "erp-connect-btn",
        "data-testid": "erp-connect-btn",
        loading: isSubmitLoading,
        href: externalAuth && urlData ? urlData.authorizationURL.URL : undefined,
        tabIndex: 0,
      }}
      cancelButtonProps={{ type: "cancel", tabIndex: 0 }}
    >
      {error && (
        <AlertStyled
          message="Oops! Something went wrong. Please try again."
          type="error"
          showIcon
        />
      )}
      {createCredentialsError && (
        <AlertStyled message="Incorrect login credentials." type="error" showIcon />
      )}
      <p>
        Authorize Center to send and receive data with {connector.name} by logging into{" "}
        {connector.shortName}.
      </p>
      {isQuickbooks(connector.type) ? (
        <QuickbooksConnectImageStyled role="img" aria-label={`${connector.shortName} connection`} />
      ) : (
        <AuthenticationForm
          form={form}
          onSubmit={handleSubmit}
          loading={formLoading}
          data={formData?.erpAuthenticationForm}
        />
      )}
    </Modal>
  );
};

ERPConnectorModal.defaultProps = {
  isUpdate: false,
};

ERPConnectorModal.propTypes = {
  existingConnector: PropTypes.object,
  connector: PropTypes.object.isRequired,
  form: PropTypes.object,
  onClose: PropTypes.func,
  isUpdate: PropTypes.bool,
};

export default Form.create()(ERPConnectorModal);
