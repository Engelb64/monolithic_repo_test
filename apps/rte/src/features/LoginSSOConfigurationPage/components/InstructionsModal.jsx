import { memo } from "react";
import { get } from "lodash";
import PropTypes from "prop-types";
import { CopyToClipboard } from "react-copy-to-clipboard";

import { Button, Input, List, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import withAuthUser from "../../../common/core-refactor/withUserAuth";
import { fileDownload, fileDownloadFromURL } from "../../../utils";
import ssoConfig from "../ssoConfig.json";
import instructionsConfig from "../ssoInstructionsConfig.json";
import { ModalStyled, StyledLabel } from "./styledComponents";

const SSOChildRenderer = ({
  label,
  userOrgID,
  pathInsert,
  spPublicCert,
  handleDownloadSPCertClick,
  type,
  downloadButtonLabel,
  loginSettings,
  fronteggIsPriority,
}) => {
  const isSSOTool = type === "RenderSSOTool";
  const isMetadata = pathInsert === "/sso/metadata/";
  const url = `https://${window.location.hostname}${pathInsert}${userOrgID}`;
  const acsUrl = fronteggIsPriority ? loginSettings?.acsUrl : url;
  const spEntityId = fronteggIsPriority ? loginSettings?.spEntityId : url;
  const urlValue = isMetadata ? spEntityId : acsUrl;
  return (
    <>
      <StyledLabel>{label}</StyledLabel>
      <Input
        className="sso-input_with-addon"
        readOnly
        value={isSSOTool ? spPublicCert : urlValue}
        addonAfter={
          <CopyToClipboard
            text={isSSOTool ? spPublicCert : urlValue}
            onCopy={() =>
              Notifier.notification({
                type: "success",
                message: "Copied to clipboard",
              })
            }
          >
            <Button
              id="copy-url-btn2"
              type="quaternary"
              size="small"
              icon="copy"
              className="sso-instructions-modal"
              data-testid="copy"
            />
          </CopyToClipboard>
        }
      />
      {/* Hiding the download button if frontegg SSO */}
      {!fronteggIsPriority && isMetadata && (
        <Button
          id="copy-url-btn1"
          type="quaternary"
          size="large"
          icon="download"
          style={{ marginTop: "0.75rem" }}
          onClick={() =>
            fileDownloadFromURL(
              `https://${window.location.hostname}${pathInsert}${userOrgID}`,
              "metadata.xml",
            )
          }
        >
          {downloadButtonLabel || `Download Metadata`}
        </Button>
      )}
      {isSSOTool && (
        <Button
          id="copy-url-btn1"
          type="quaternary"
          size="large"
          icon="download"
          style={{ marginTop: "0.75rem" }}
          onClick={handleDownloadSPCertClick}
        >
          {downloadButtonLabel || `Download SP Certificate`}
        </Button>
      )}
    </>
  );
};

const InstructionsModal = ({
  onCancel,
  isVisible,
  authUser,
  identityProviderId,
  spPublicCert,
  loginSettings,
  fronteggIsPriority,
}) => {
  const userOrgID = get(authUser, "organization.ID");
  const baseConfig = instructionsConfig[identityProviderId] || instructionsConfig.default;
  const config = [];
  instructionsConfig.default.forEach((item, i) => {
    config.push(baseConfig[i]?.label ? baseConfig[i] : { ...item, ...baseConfig[i] });
  });

  const identityProviderName = ssoConfig.find(
    (identity) => identity.ID === identityProviderId,
  )?.name;

  const handleDownloadSPCertClick = () => {
    if (spPublicCert) {
      fileDownload(
        spPublicCert ? ["\ufeff", spPublicCert] : "",
        "sp_certificate.pem",
        "application/x-pem-file",
      );
    }
  };

  return (
    <ModalStyled
      id="sso-instructions-modal"
      visible={isVisible}
      title="Single-Sign-On (SSO) Instructions"
      footer={
        <Button
          onClick={onCancel}
          type="quaternary"
          style={{
            color: `${Colors.white} !important`,
            backgroundColor: `${Colors.midnight} !important`,
          }}
        >
          Close
        </Button>
      }
    >
      <List>
        {config.map((item) => {
          const label = item.replaceInLabel
            ? item.label.replace(item.replaceInLabel, identityProviderName || "Issuer")
            : item.label;
          return (
            <List.Item key={label}>
              {label}
              {item.children?.map((child) => (
                <SSOChildRenderer
                  key={child.type}
                  label={child.label}
                  userOrgID={userOrgID}
                  pathInsert={child.pathInsert}
                  type={child.type}
                  downloadButtonLabel={child.downloadButtonLabel}
                  spPublicCert={spPublicCert}
                  fronteggIsPriority={fronteggIsPriority}
                  loginSettings={loginSettings}
                  handleDownloadSPCertClick={handleDownloadSPCertClick}
                />
              ))}
            </List.Item>
          );
        })}
      </List>
    </ModalStyled>
  );
};

SSOChildRenderer.propTypes = {
  label: PropTypes.string,
  userOrgID: PropTypes.string,
  pathInsert: PropTypes.string,
  spPublicCert: PropTypes.string,
  downloadButtonLabel: PropTypes.string,
  handleDownloadSPCertClick: PropTypes.func,
  type: PropTypes.string,
  loginSettings: PropTypes.object,
  fronteggIsPriority: PropTypes.bool,
};

InstructionsModal.propTypes = {
  onCancel: PropTypes.func.isRequired,
  isVisible: PropTypes.bool,
  authUser: PropTypes.object,
  identityProviderId: PropTypes.string,
  spPublicCert: PropTypes.string,
  loginSettings: PropTypes.object,
  fronteggIsPriority: PropTypes.bool,
};

export default withAuthUser(memo(InstructionsModal));
