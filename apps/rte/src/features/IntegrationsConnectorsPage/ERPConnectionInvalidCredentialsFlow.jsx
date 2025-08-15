import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useQuery } from "react-apollo";

import { Form } from "@core/ui-legacy";

import { GET_ERP_AUTH_URL } from "../../services/graphql/queries";
import { isExternalAuth } from "../../utils/erp";
import { constructRoute, INTEGRATIONS_SETUP } from "../../utils/routes";
import ERPConnectionCredentialsUpdateSuccessModal from "./ERPConnectionCredentialsUpdateSuccessModal";
import ERPConnectionInvalidCredentialsModal from "./ERPConnectionInvalidCredentialsModal";
import { GET_ERP_AUTH_FORM } from "./ERPConnectorModal";
import ERPConnectorUpdateModal from "./ERPConnectorUpdateModal";

const defaultModals = {
  update: false,
  invalidCredential: false,
  success: false,
};

const ERPConnectionInvalidCredentialsFlow = ({ connector, showUpdateFlow, resetFlow }) => {
  const externalAuth = isExternalAuth(connector?.type);
  const {
    data: urlData,
    loading: urlLoading,
    error: urlError,
  } = useQuery(GET_ERP_AUTH_URL, {
    skip: !externalAuth,
    variables: {
      url: `${window.location.origin}${constructRoute(INTEGRATIONS_SETUP, {
        erpType: connector?.type,
      })}`,
      connectorType: connector?.type,
    },
  });

  const {
    data: formData,
    loading,
    error,
  } = useQuery(GET_ERP_AUTH_FORM, {
    variables: {
      connectorType: connector?.type,
      forCenter: false,
      isUpdate: true,
    },
    skip: !connector?.type || externalAuth,
  });

  const [showModals, setShowModals] = useState(defaultModals);

  useEffect(() => {
    if (showUpdateFlow) {
      setShowModals({
        update: false,
        success: false,
        invalidCredential: true,
      });
    } else {
      setShowModals(defaultModals);
    }
  }, [showUpdateFlow, setShowModals]);

  return (
    <>
      <ERPConnectionInvalidCredentialsModal
        showModal={showUpdateFlow && showModals.invalidCredential}
        connector={connector}
        onUpdateCredentialsClick={() => setShowModals({ ...defaultModals, update: true })}
        externalLinkLoading={urlLoading}
        externalLinkLoadingError={urlError}
        externalLink={externalAuth && urlData?.authorizationURL?.URL}
        onClose={() => {
          setShowModals({ ...defaultModals });
          resetFlow();
        }}
      />
      <ERPConnectorUpdateModal
        formData={formData}
        showModal={showUpdateFlow && showModals.update}
        connector={connector}
        loadingFormFields={loading}
        errorLoadingFormFields={error}
        onSuccess={() => setShowModals({ ...defaultModals, success: true })}
        onClose={() => {
          setShowModals({ ...defaultModals, invalidCredential: true });
          resetFlow();
        }}
      />
      <ERPConnectionCredentialsUpdateSuccessModal
        showModal={showUpdateFlow && showModals.success}
        connector={connector}
        onClose={() => {
          setShowModals(defaultModals);
          resetFlow();
        }}
      />
    </>
  );
};

ERPConnectionInvalidCredentialsFlow.propTypes = {
  showUpdateFlow: PropTypes.bool,
  connector: PropTypes.object.isRequired,
  resetFlow: PropTypes.func,
};

export default Form.create()(ERPConnectionInvalidCredentialsFlow);
