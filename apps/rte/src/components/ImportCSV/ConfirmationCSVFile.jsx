import { useState } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Checkbox, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import { CSV_MIME_TYPES } from "../../utils/constants";
import {
  COST_CENTERS,
  EXPENSE_FIELDS_EDIT,
  EXPENSE_FIELDS_MAPPING_CONFIGURATION,
  USERS,
} from "../../utils/routes";
import Dropzone from "../Dropzone";
import SimpleButton from "../SimpleButton";

const InfoContent = styled.p`
  color: ${Colors.monumental};
`;

const ActionsWrapper = styled.div`
  display: flex;
  justify-content: flex-end;
  padding-bottom: 1.5rem;

  button:not(:last-child) {
    margin-right: 0.5rem;
  }

  button:first-child {
    display: flex;
    align-items: center;
    max-width: 55%;
    padding-right: 0;
    margin-left: 0 !important;
    margin-right: auto;
  }
`;

const DownloadListItemsButton = sansProps(styled, { visible: true })(Button)`
  display: flex;
  align-items: center;
  visibility: ${({ visible }) => (visible ? "visible" : "hidden")};
  span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  i {
    margin-bottom: 0.25rem;
  }
  \ &:not(.ant-btn-background-ghost):not([disabled]) {
    border: 0 !important;
    color: #166fbd !important;
  }

  :disabled {
    border: 0 !important;
    background-color: white;
  }
`;

const DropzoneStyled = sansProps(styled, { loading: true })(Dropzone)`
  width: 100%;
  height: 15.5rem;
  margin-top: 0.5rem;
  overflow: hidden;
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  border: 1px dashed ${Colors.placeholder_gray};

  & > .ant-spin-nested-loading,
  & > .ant-spin-nested-loading > div {
    height: ${({ loading }) => (loading ? "auto" : "100%")};
    margin: ${({ loading }) => (loading ? "2rem 1.5rem 0" : "inherit")};
`;

const StatusStyled = styled.div`
  margin: 0.5rem 0 0 1rem;
`;

const CheckboxStyled = styled(Checkbox)`
  margin: 0 !important;
`;

const ImportOptions = styled.p`
  color: ${Colors.dark_gray};
  font-weight: 375;
  font-size: 12px;
  text-transform: uppercase;
  margin: 0;
`;

const CheckboxesWrapper = styled.div`
  display: flex;
  margin: 2rem 0 1rem 1rem !important;
  flex-direction: column;
  row-gap: 0.5rem;
`;

const CrossIcon = styled(Icon)`
  position: absolute;
  color: ${Colors.placeholder_gray};
  margin-left: -0.375rem;
  padding-top: 0.625rem;
`;

const DropSVGLargeIcon = styled(Icon)`
  padding-top: 0.94rem;
  font-size: 3.25rem;
  color: ${Colors.placeholder_gray};
`;

const CircleIcon = styled(Icon)`
  color: ${Colors.success_green};
  margin-right: 0.22rem;
`;

const WarningIcon = styled(Icon)`
  color: ${Colors.danger_red};
  margin-right: 0.22rem;
`;

const FileNameWrapper = styled.p`
  margin-top: 0.5rem;
  font-weight: bold;
`;

const SimpleBlueButton = styled(SimpleButton)`
  color: ${Colors.link_blue};
  display: inline;
`;

const Plug = styled.div`
  margin: 1rem 0 1rem 1rem !important;
`;

const ConfirmationCSVFile = ({
  handleDrop,
  onDropRejected,
  status,
  fileName,
  onCancel,
  navigate,
  importAction,
  setFileName,
  deactivateExistingItems,
  setDeactivateItemsCheckbox,
  deactivateVisibilityRules,
  setDeactivateVisibilityRulesCheckbox,
  disabledDeactivateVisibilityRulesCheckbox,
  isLoading,
  flowTextObject,
  handleDownloadFile,
  isDownloadingFile,
  match,
  validationError,
  downloadErrorData,
  onRemoveFile,
  showVisibilityRulesCheckbox,
}) => {
  const [importActionLoading, setImportActionLoading] = useState(false);
  const { downloadErrBtn, downloadBtn, importBtn } = flowTextObject;

  const errorDownloadURI = validationError?.downloadURI || downloadErrorData?.error?.downloadURI;

  const loading = importActionLoading || isLoading;

  const importActionHandler = async () => {
    try {
      setImportActionLoading(true);
      await importAction();
    } finally {
      setImportActionLoading(false);
    }
  };

  const renderActions = () => (
    <ActionsWrapper>
      <DownloadListItemsButton
        icon="file-text"
        onClick={handleDownloadFile}
        loading={isDownloadingFile}
        visible={downloadBtn || errorDownloadURI}
      >
        {errorDownloadURI ? downloadErrBtn : downloadBtn}
      </DownloadListItemsButton>
      <Button
        id="cancel-csv-dialog-btn"
        key="cancel-csv-dialog-btn"
        type="cancel"
        size="large"
        onClick={onCancel}
      >
        Cancel
      </Button>
      <Button
        id="csv-load-choose-btn"
        data-testid="csv-load-choose-btn"
        key="csv-load-choose-btn"
        type="primary"
        size="large"
        onClick={importActionHandler}
        disabled={!!status}
        loading={loading}
      >
        {importBtn}
      </Button>
    </ActionsWrapper>
  );

  const renderUpdateFile = (openFileDialog) => (
    <p>
      Drop to replace or&nbsp;
      <SimpleBlueButton disabled={loading} id="upload-receipt-button" onClick={openFileDialog}>
        choose a new file
      </SimpleBlueButton>
    </p>
  );

  const renderUploadingStatus = () => {
    if (status && !validationError?.message && !downloadErrorData?.error) {
      return (
        <StatusStyled>
          <WarningIcon type="exclamation-circle" theme="filled" />
          {status.message}
        </StatusStyled>
      );
    }
    if (validationError?.message) {
      return (
        <StatusStyled>
          <WarningIcon type="exclamation-circle" theme="filled" />
          {validationError?.message}
        </StatusStyled>
      );
    }
    if (downloadErrorData?.error) {
      return (
        <StatusStyled>
          <WarningIcon type="exclamation-circle" theme="filled" />{" "}
          {downloadErrorData?.error.message}
        </StatusStyled>
      );
    }
    return (
      <StatusStyled>
        <CircleIcon type="check-circle" theme="filled" />
        No errors with file.
      </StatusStyled>
    );
  };

  const renderCheckBox = () => {
    if (![USERS].includes(match?.path)) {
      return (
        <CheckboxesWrapper>
          {[EXPENSE_FIELDS_EDIT].includes(match?.path) ? (
            <ImportOptions>file options</ImportOptions>
          ) : null}
          <CheckboxStyled
            defaultChecked={deactivateExistingItems}
            onChange={(e) => setDeactivateItemsCheckbox(e.target.checked)}
            disabled={loading}
          >
            {flowTextObject.deactivateCheckbox}
          </CheckboxStyled>
          {[EXPENSE_FIELDS_EDIT].includes(match?.path) && showVisibilityRulesCheckbox ? (
            <CheckboxStyled
              defaultChecked={deactivateVisibilityRules}
              onChange={(e) => setDeactivateVisibilityRulesCheckbox(e.target.checked)}
              disabled={loading || disabledDeactivateVisibilityRulesCheckbox}
            >
              {flowTextObject.deactivateVisibilityRulesCheckbox}
            </CheckboxStyled>
          ) : null}
        </CheckboxesWrapper>
      );
    }
    return <Plug />;
  };

  const handleRemoveFile = () => {
    if (!loading) {
      setFileName(null);
      navigate(0);
    }

    onRemoveFile();
  };

  const renderSubtitle = (errorStatus) => {
    if (
      validationError?.message &&
      validationError?.downloadURI &&
      [USERS, EXPENSE_FIELDS_MAPPING_CONFIGURATION, COST_CENTERS].includes(match?.path)
    ) {
      return flowTextObject?.errorDownloading?.description(validationError.downloadURI);
    }
    if (downloadErrorData?.error) {
      return flowTextObject?.errorImporting?.description(downloadErrorData.error.downloadURI);
    }
    if (errorStatus) {
      return "Errors were found with uploaded file.";
    }
    return flowTextObject.errorStatus;
  };

  return (
    <>
      <InfoContent>{renderSubtitle(status)}</InfoContent>
      <DropzoneStyled
        onDrop={(accepted) => handleDrop(accepted, navigate)}
        maxSize={25000000}
        onDropRejected={(rejected) => onDropRejected(rejected, navigate)}
        accept={CSV_MIME_TYPES}
        disabled={loading}
      >
        {({ openFileDialog }) => (
          <>
            <div>
              <DropSVGLargeIcon type="file" />
              <CrossIcon type="close" data-testid="remove-file-btn" onClick={handleRemoveFile} />
            </div>
            <FileNameWrapper>{fileName}</FileNameWrapper>
            {renderUpdateFile(openFileDialog)}
          </>
        )}
      </DropzoneStyled>
      <div>
        {renderUploadingStatus()}
        {renderCheckBox()}
      </div>
      {renderActions()}
    </>
  );
};

ConfirmationCSVFile.propTypes = {
  fileName: PropTypes.string,
  flowTextObject: PropTypes.object.isRequired,
  deactivateExistingItems: PropTypes.bool,
  setDeactivateItemsCheckbox: PropTypes.func,
  deactivateVisibilityRules: PropTypes.bool,
  setDeactivateVisibilityRulesCheckbox: PropTypes.func,
  disabledDeactivateVisibilityRulesCheckbox: PropTypes.bool,
  handleDrop: PropTypes.func,
  onDropRejected: PropTypes.func,
  status: PropTypes.object,
  navigate: PropTypes.func,
  onCancel: PropTypes.func,
  importAction: PropTypes.func,
  setFileName: PropTypes.func,
  isLoading: PropTypes.bool,
  handleDownloadFile: PropTypes.func,
  isDownloadingFile: PropTypes.bool,
  match: PropTypes.object,
  validationError: PropTypes.shape({
    downloadURI: PropTypes.string,
    message: PropTypes.string,
  }),
  downloadErrorData: PropTypes.object,
  onRemoveFile: PropTypes.func,
  showVisibilityRulesCheckbox: PropTypes.bool,
};

export default ConfirmationCSVFile;
