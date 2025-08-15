import { useEffect, useState } from "react";
import { isEqual } from "lodash";
import PropTypes from "prop-types";

import { useFlag } from "@core/feature-flags/clients";
import { Button, Form, Notifier } from "@core/ui-legacy";

import API from "../../../services/rest/api";
import ssoConfig from "../ssoConfig.json";
import AllowedDomainsBlock from "./blocks/AllowedDomainsBlock";
import EditCancelButton from "./blocks/EditCancelButton";
import IdentityProviderBlock from "./blocks/IdentityProviderBlock";
import IdentityProviderSSOUrlBlock from "./blocks/IdentityProviderSSOUrlBlock";
import IssuerBlock from "./blocks/IssuerBlock";
import MethodBlock from "./blocks/MethodBlock";
import PublicCertificateBlock from "./blocks/PublicCertificateBlock";
import CancelModal from "./CancelModal";
import ConfirmSavingChangesModal from "./ConfirmSavingChangesModal";
import ImportCertModal from "./ImportCertModal";
import ImportModalMetadata from "./ImportModal";
import InstructionsModal from "./InstructionsModal";
import { ButtonStyled, Title } from "./styledComponents";

const decodeCertificate = (encoded) => {
  try {
    return atob(encoded);
  } catch (e) {
    window.console.error(e);
  }

  return "";
};

const LoginOptions = ({
  loginSettings,
  form,
  setIsEditMode,
  isEditMode,
  fetchLoginSettings,
  spPublicCert,
}) => {
  const [isShowingCancelDialog, setIsShowingCancelDialog] = useState(false);
  const [isShowingConfirmDialog, setIsShowingConfirmDialog] = useState(false);
  const [isShowingInstructionsDialog, setIsShowingInstructionsDialog] = useState(false);
  const [currentProviderConfig, setCurrentProviderConfig] = useState({});
  const [isSso, setIsSso] = useState(false);

  const fronteggMigrationStatus = useFlag("migration-cognito-to-frontegg");
  const isFronteggEnabledOrg = useFlag("release-frontegg-integration");

  const hideNonFronteggValues =
    (fronteggMigrationStatus === "live" || fronteggMigrationStatus === "complete") &&
    isFronteggEnabledOrg;
  const fronteggProvider = loginSettings?.configMetadata?.selectedGuide?.split("/")[1];
  const isLoginSettingsSSO = loginSettings.loginOption === "sso";
  const isFronteggSSOEnabled = !!loginSettings.enabled && loginSettings.type === "saml";
  const isSSOEnabled = (isLoginSettingsSSO || isFronteggSSOEnabled) && !isEditMode;
  useEffect(() => {
    setIsSso(form.getFieldValue("loginOption") === "sso" || isSSOEnabled);

    setCurrentProviderConfig(
      ssoConfig.find((provider) => {
        const isIdentityProvider = provider.ID === form.getFieldValue("identityProvider");
        const isLoginIdentityProvider = provider.ID === loginSettings.identityProvider;
        const isFronteggProvider = provider.ID === fronteggProvider;
        return isIdentityProvider || isLoginIdentityProvider || isFronteggProvider;
      }),
    );
  }, [form, isEditMode, loginSettings.identityProvider, loginSettings.loginOption]);

  const [isShowingImportDialog, setIsShowingImportDialog] = useState(false);
  const [isShowingImportCertDialog, setIsShowingImportCertDialog] = useState(false);
  const [isUpdatingLoginSettings, setIsUpdatingLoginSettings] = useState(false);
  const [identityProviderId, setIdentityProviderId] = useState(
    hideNonFronteggValues ? fronteggProvider : loginSettings.identityProvider,
  );
  const isFormUnchanged = (values) =>
    isEqual(
      {
        loginOption: values.loginOption,
        identityProvider: values.identityProvider,
        issuer: values.issuer,
        identityProviderSSOUrl: values.identityProviderSSOUrl,
        allowedDomains: values.allowedDomains,
        publicCertificate: values.publicCertificate,
      },
      {
        loginOption: loginSettings.loginOption,
        identityProvider: loginSettings.identityProvider,
        issuer: loginSettings.issuer,
        identityProviderSSOUrl: loginSettings.identityProviderSSOUrl,
        allowedDomains: loginSettings.allowedDomains
          ?.map((domainConf) => domainConf.domain)
          .join(", "),
        publicCertificate: loginSettings.publicCertificate,
      },
    );

  const onSubmit = () => {
    form.validateFields(async (err, values) => {
      if (!err) {
        if (isFormUnchanged(values)) {
          setIsEditMode(false);
          return;
        }

        try {
          setIsUpdatingLoginSettings(true);
          const request = {
            ...loginSettings,
            ...values,
            allowedDomains:
              values.allowedDomains ??
              loginSettings.allowedDomains?.map((domainConf) => domainConf.domain).join(", "),
          };

          await API.updateLoginSettings(request);

          fetchLoginSettings();

          Notifier.notification({
            type: "success",
            message: "Changes saved",
            description: "Login options have been saved.",
          });
        } catch (error) {
          Notifier.notification({
            type: "error",
            message: "Changes save",
            description: error.message ?? "Login options have not been saved.",
          });
        }
        setIsUpdatingLoginSettings(false);
        setIsEditMode(false);
      }
    });
  };
  const onDiscardChanges = () => {
    setIsEditMode(false);
    setIsShowingCancelDialog(false);
  };

  const hideImportCertDialog = () => setIsShowingImportCertDialog(false);

  const hideImportDialog = () => setIsShowingImportDialog(false);

  const magicLinkOrEmailAndPassword = hideNonFronteggValues ? "Magic Link" : "Email / Password";

  return (
    <>
      <Title>
        <Title.Text>Login Options</Title.Text>
        <EditCancelButton
          isEditMode={isEditMode}
          onClick={isEditMode ? () => setIsShowingCancelDialog(true) : () => setIsEditMode(true)}
        />
      </Title>
      <Form id="login-options">
        <MethodBlock
          isEditMode={isEditMode}
          form={form}
          isSSOEnabled={isSSOEnabled}
          nonSSOText={magicLinkOrEmailAndPassword}
          setIsShowingImportDialog={setIsShowingImportDialog}
          setIsShowingImportCertDialog={setIsShowingImportCertDialog}
        />

        {isSso && (
          <>
            {/* Add "identityProviderLabel" in ssoConfig.json to change label */}
            <IdentityProviderBlock
              isEditMode={isEditMode}
              blockProps={{
                label: currentProviderConfig?.identityProviderLabel || "Identity Provider",
                id: currentProviderConfig?.ID || "",
                name: currentProviderConfig?.name || "",
              }}
              form={form}
              setIdentityProviderId={setIdentityProviderId}
            />
            {/* Add "issuerLabel" in ssoConfig.json to change label */}
            <IssuerBlock
              isEditMode={isEditMode}
              issuer={loginSettings.issuer}
              blockProps={{
                label: currentProviderConfig?.issuerLabel || "Issuer",
                id: currentProviderConfig?.ID || "",
                name: currentProviderConfig?.name || "",
              }}
              form={form}
              isInputHidden={hideNonFronteggValues}
              setIsShowingInstructionsDialog={() => setIsShowingInstructionsDialog(true)}
            />
            {/* Add "identityProviderSSOUrlLabel" in ssoConfig.json to change label */}
            <IdentityProviderSSOUrlBlock
              isEditMode={isEditMode}
              identityProviderSSOUrl={
                hideNonFronteggValues
                  ? loginSettings.ssoEndpoint
                  : loginSettings.identityProviderSSOUrl
              }
              blockProps={{
                label:
                  currentProviderConfig?.identityProviderSSOUrlLabel || "Identity Provider SSO URL",
              }}
              form={form}
            />
            {isEditMode && (
              <Button
                id="import-metadata-btn"
                type="quaternary"
                size="large"
                icon="file-text"
                onClick={() => setIsShowingImportDialog(true)}
                style={{ margin: "1rem 0 0" }}
              >
                Import Metadata
              </Button>
            )}

            {/* Add "allowedDomainsLabel" in ssoConfig.json to change label */}
            <AllowedDomainsBlock
              isEditMode={isEditMode}
              allowedDomains={
                hideNonFronteggValues
                  ? loginSettings?.domains.map((domainConf) => domainConf.domain).join(", ")
                  : loginSettings?.allowedDomains?.map((domainConf) => domainConf.domain).join(", ")
              }
              blockProps={{
                label: currentProviderConfig?.allowedDomainsLabel || "Allowed Domains",
              }}
              form={form}
            />
            {/* Add "publicCertificateLabel" in ssoConfig.json to change label */}
            <PublicCertificateBlock
              isEditMode={isEditMode}
              publicCertificate={
                hideNonFronteggValues
                  ? decodeCertificate(loginSettings.publicCertificate)
                  : loginSettings?.publicCertificate
              }
              blockProps={{
                label: currentProviderConfig?.publicCertificateLabel || "Public Certificate",
              }}
              form={form}
              setIsShowingImportCertDialog={setIsShowingImportCertDialog}
            />
          </>
        )}
      </Form>
      {isEditMode ? (
        <ButtonStyled
          id="update-login-options-btn"
          data-testid="update-login-options-btn"
          type="primary"
          size="large"
          onClick={() => setIsShowingConfirmDialog(true)}
          loading={isUpdatingLoginSettings}
        >
          Update
        </ButtonStyled>
      ) : null}
      <ConfirmSavingChangesModal
        isVisible={isShowingConfirmDialog}
        onCancel={() => setIsShowingConfirmDialog(false)}
        onOk={() => {
          setIsShowingConfirmDialog(false);
          onSubmit();
        }}
      />
      <CancelModal
        isVisible={isShowingCancelDialog}
        onCancel={onDiscardChanges}
        onOk={() => setIsShowingCancelDialog(false)}
      />
      {isShowingInstructionsDialog && (
        <InstructionsModal
          isVisible
          onCancel={() => setIsShowingInstructionsDialog(false)}
          identityProviderId={identityProviderId}
          loginSettings={loginSettings}
          fronteggIsPriority={hideNonFronteggValues}
          spPublicCert={spPublicCert}
        />
      )}
      <ImportModalMetadata
        form={form}
        isVisible={isShowingImportDialog}
        onCancel={hideImportDialog}
      />
      <ImportCertModal
        form={form}
        isVisible={isShowingImportCertDialog}
        onCancel={hideImportCertDialog}
      />
    </>
  );
};

LoginOptions.propTypes = {
  loginSettings: PropTypes.object,
  form: PropTypes.object,
  isEditMode: PropTypes.bool,
  setIsEditMode: PropTypes.func.isRequired,
  fetchLoginSettings: PropTypes.func.isRequired,
  spPublicCert: PropTypes.string,
};

export default Form.create({})(LoginOptions);
