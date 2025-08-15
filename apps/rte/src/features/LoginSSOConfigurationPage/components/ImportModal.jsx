import { memo, useState } from "react";
import PropTypes from "prop-types";

import { Button } from "@core/ui-legacy";

import DropSVGIcon from "../../../assets/imgs/drop-csv.svg?react";
import withAuthUser from "../../../common/core-refactor/withUserAuth";
import { MIME_TYPES, XML_MIME_TYPES } from "../../../utils/constants";
import {
  ActionsWrapper,
  ChooseFileButton,
  CircleIcon,
  DropSVGLargeIcon,
  DropWrapper,
  DropzoneStyled,
  FileNameWrapper,
  InfoContent,
  LinkUploadText,
  ModalStyled,
  StatusStyled,
  UploadNewFileText,
  WarningIcon,
  WrapperFileName,
} from "./styledComponents";

const METADATA_NS = "urn:oasis:names:tc:SAML:2.0:metadata";
const SIGNATURE_NS = "http://www.w3.org/2000/09/xmldsig#";

const ImportModalMetadata = ({ form, onCancel, isVisible, navigate }) => {
  const [fileData, setFileData] = useState(null);
  const [isLoadingFinished, setIsLoadingFinished] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [fileName, setFileName] = useState("");

  const UploadingStatus = () => (
    <StatusStyled>
      {errorMessage && (
        <>
          <WarningIcon type="exclamation-circle" theme="filled" />
          {errorMessage}
        </>
      )}

      {!errorMessage && (
        <>
          <CircleIcon type="check-circle" theme="filled" />
          No errors with file.
        </>
      )}
    </StatusStyled>
  );
  const resetModal = () => {
    setFileData(null);
    setErrorMessage(null);
    setIsLoadingFinished(false);
  };

  const handleCloseModal = () => {
    resetModal();
    onCancel();
  };
  const validateUploadedFile = async (file) => {
    if (file.type !== MIME_TYPES.xml) {
      await setErrorMessage("Invalid file format. Please upload a valid metadata file.");
      return true;
    }
    return false;
  };

  const handleUpload = () => {
    const { url, issuer, certificate } = fileData;
    if (url && issuer && certificate) {
      form.setFieldsValue({
        identityProviderSSOUrl: url,
        issuer,
        publicCertificate: certificate,
      });
      handleCloseModal();
    }
  };

  const handleDrop = async (files) => {
    if (files && files.length > 0) {
      const file = files[0];
      setFileName(file.name);
      if (await validateUploadedFile(file)) {
        setIsLoadingFinished(true);
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const parser = new DOMParser();
        const doc = parser.parseFromString(e.target.result, "application/xml");

        const entityDescriptor = doc.getElementsByTagNameNS(METADATA_NS, "EntityDescriptor")[0];
        const singleSignOnService = doc.getElementsByTagNameNS(
          METADATA_NS,
          "SingleSignOnService",
        )[0];
        const x509Certificate = doc.getElementsByTagNameNS(SIGNATURE_NS, "X509Certificate")[0];

        const isFileFieldsExist = entityDescriptor && singleSignOnService && x509Certificate;

        if (isFileFieldsExist) {
          const idpUrlValue = singleSignOnService.getAttribute("Location").trim();
          const idpIssuerValue = entityDescriptor.getAttribute("entityID").trim();
          const certificate = x509Certificate.innerHTML.trim();

          setFileData({
            url: idpUrlValue,
            issuer: idpIssuerValue,
            certificate,
          });

          setIsLoadingFinished(true);
          setErrorMessage(null);
        } else {
          setIsLoadingFinished(true);
          setErrorMessage("Something went wrong. Recheck your xml file and try again");
        }
      };

      reader.readAsText(file);
    }
  };

  const Loading = (openFileDialog) => (
    <DropWrapper>
      <DropSVGIcon />
      <h3>Drop XML file to upload</h3>
      or
      <ChooseFileButton
        id="xml-load-choose-btn"
        data-testid="xml-load-choose-btn"
        key="xml-load-choose-btn"
        type="primary"
        size="large"
        onClick={openFileDialog.openFileDialog}
      >
        Choose file
      </ChooseFileButton>
    </DropWrapper>
  );

  const LoadingFinished = (openFileDialog) => (
    <>
      <WrapperFileName>
        <DropSVGLargeIcon type="file-text" />
        <FileNameWrapper>{fileName}</FileNameWrapper>
      </WrapperFileName>
      <UploadNewFileText>
        Drop to replace or{" "}
        <LinkUploadText onClick={openFileDialog.openFileDialog}>choose a new file</LinkUploadText>
      </UploadNewFileText>
    </>
  );

  return (
    <ModalStyled
      id="sso-import-metadata-modal"
      visible={isVisible}
      title="Import Metadata"
      footer={
        <ActionsWrapper>
          <Button
            id="cancel-xml-dialog-btn"
            key="cancel-xml-dialog-btn"
            data-testid="cancel-xml-dialog-btn"
            type="cancel"
            size="small"
            onClick={handleCloseModal}
          >
            Cancel
          </Button>
          <Button
            id="upload-xml-dialog-btn"
            key="upload-xml-dialog-btn"
            data-testid="upload-xml-dialog-btn"
            type="primary"
            size="small"
            disabled={errorMessage || !isLoadingFinished}
            onClick={handleUpload}
          >
            Upload
          </Button>
        </ActionsWrapper>
      }
    >
      <InfoContent>
        Drag and drop or choose a file to import. The accepted file format is .XML
      </InfoContent>
      <DropzoneStyled
        onDrop={(accepted) => handleDrop(accepted)}
        maxSize={25000000}
        accept={XML_MIME_TYPES}
        data-testid="xml-import-dropzone"
      >
        {({ openFileDialog }) => (
          <>
            {isLoadingFinished ? (
              <LoadingFinished openFileDialog={openFileDialog} />
            ) : (
              <Loading openFileDialog={openFileDialog} />
            )}
          </>
        )}
      </DropzoneStyled>
      {isLoadingFinished && <UploadingStatus />}
    </ModalStyled>
  );
};

ImportModalMetadata.propTypes = {
  onCancel: PropTypes.func.isRequired,
  isVisible: PropTypes.bool,
  navigate: PropTypes.func,
  form: PropTypes.object,
};

export default withAuthUser(memo(ImportModalMetadata));
