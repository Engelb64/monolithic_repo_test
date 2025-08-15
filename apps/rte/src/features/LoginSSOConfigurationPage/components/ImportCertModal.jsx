import { memo, useState } from "react";
import _ from "lodash";
import PropTypes from "prop-types";

import { Button } from "@core/ui-legacy";

import DropSVGIcon from "../../../assets/imgs/drop-csv.svg?react";
import withAuthUser from "../../../common/core-refactor/withUserAuth";
import { SSO_IDP_PUBLIC_CERT_TYPES } from "../../../utils/constants";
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

const ImportCertModal = ({ form, onCancel, isVisible, navigate }) => {
  const [fileContent, setFileContent] = useState(null);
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

  const handleCloseModal = () => {
    resetModal();
    onCancel();
  };
  const validateUploadedFile = async (file) => {
    if (
      !Object.keys(SSO_IDP_PUBLIC_CERT_TYPES).includes(file.type) &&
      !file.name.endsWith(".crt") &&
      !file.name.endsWith(".pem") &&
      !file.name.endsWith(".cer") &&
      !file.name.endsWith(".cert")
    ) {
      await setErrorMessage("Invalid file format. Please upload a valid certificate file.");
      return true;
    }
    return false;
  };

  const resetModal = () => {
    setFileContent(null);
    setErrorMessage(null);
    setIsLoadingFinished(false);
  };

  const handleUpload = () => {
    form.setFieldsValue({
      publicCertificate: fileContent,
    });
    handleCloseModal();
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
        const certificate = e.target.result;
        if (
          !_.isString(certificate) ||
          _.isEmpty(certificate) ||
          !certificate.includes("-----BEGIN") ||
          !certificate.includes("-----END")
        ) {
          setErrorMessage("Invalid certificate format. Please upload a valid certificate file.");
          setIsLoadingFinished(true);
          return;
        }

        setFileContent(certificate.trim());
        setIsLoadingFinished(true);
        setErrorMessage(null);
      };
      reader.readAsText(file);
    }
  };

  const Loading = (openFileDialog) => (
    <DropWrapper>
      <DropSVGIcon />
      <h3>Drag and drop a file here</h3>
      or
      <ChooseFileButton
        id="cert-load-choose-btn"
        data-testid="cert-load-choose-btn"
        key="cert-load-choose-btn"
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
      id="sso-import-cert-modal"
      visible={isVisible}
      title="Import Public Certificate"
      footer={
        <ActionsWrapper>
          <Button
            id="cancel-cert-dialog-btn"
            key="cancel-cert-dialog-btn"
            data-testid="cancel-cert-dialog-btn"
            type="cancel"
            size="small"
            onClick={handleCloseModal}
          >
            Cancel
          </Button>
          <Button
            id="upload-cert-dialog-btn"
            key="upload-cert-dialog-btn"
            data-testid="upload-cert-dialog-btn"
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
        Drag and drop or choose a file to import. The accepted file formats are: .PEM, .CRT, .CER,
        .CERT
      </InfoContent>
      <DropzoneStyled
        onDrop={(accepted) => handleDrop(accepted)}
        maxSize={25000000}
        accept={SSO_IDP_PUBLIC_CERT_TYPES}
        data-testid="cert-import-dropzone"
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

ImportCertModal.propTypes = {
  onCancel: PropTypes.func.isRequired,
  isVisible: PropTypes.bool,
  navigate: PropTypes.func,
  form: PropTypes.object,
};

export default withAuthUser(memo(ImportCertModal));
