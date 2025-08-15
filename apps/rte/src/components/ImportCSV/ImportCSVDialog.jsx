import { useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import { withRouter } from "react-router-dom";
import styled from "styled-components";
import { generateMedia } from "styled-media-query";

import { Button } from "@core/ui";
import { Checkbox, Modal, Notifier, Wizard } from "@core/ui-legacy";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import { UPDATE_JOB_STATUS } from "../../services/graphql/queries";
import API from "../../services/rest/api";
import { fileDownload, fileDownloadFromURL, sleep } from "../../utils";
import { CSV_CHAR_ERROR, IMPORT_TYPES } from "../../utils/constants";
import { deepParseJson } from "../../utils/deepParseJson";
import {
  COST_CENTERS,
  EXPENSE_FIELDS_EDIT,
  EXPENSE_FIELDS_MAPPING_CONFIGURATION,
  EXPENSE_TYPES,
  USERS,
} from "../../utils/routes";
import ConfirmationCSVFile from "./ConfirmationCSVFile";
import { getFlowText } from "./importUtils";
import LoadCSVFile from "./LoadCSVFile";
import SelectCSVFile from "./SelectCSVFile";

const media = generateMedia({
  medium: "62.75rem",
});
const ImportModal = styled(Modal)`
  width: 42rem !important;

  ${media.lessThan("medium")`
    .ant-modal-content {
      min-height: 100%;
      height: auto !important;
    }
  `};
`;
const DownloadDisabledModal = styled(Modal)`
  width: 42rem !important;

  ${media.lessThan("medium")`
    .ant-modal-content {
      min-height: 100%;
      height: auto !important;
    }
  `};
`;

const IncludeVisibilityRulesCheckbox = styled(Checkbox)`
  margin-top: 1rem;
`;

const ImportCSVModal = ({
  match,
  fieldName,
  uploading,
  isLoading,
  importError,
  setImportError,
  importAction,
  downloadAction,
  showImportModal,
  setShowImportModal,
  setBucketInfo,
  isDownloadEnabled,
  deactivateExistingItems,
  setDeactivateItemsCheckbox,
  deactivateVisibilityRules,
  setDeactivateVisibilityRulesCheckbox,
  disabledDeactivateVisibilityRulesCheckbox,
  setDisabledDeactivateVisibilityRulesCheckbox,
  setManualImportLoadingState,
  buttonSize,
  validationError,
  downloadErrorData,
  setValidationError,
  setImportDownloadErrorData,
  buttonLoading = false,
  setIncludeVisibilityRules,
  isExportModal,
  showVisibilityRulesCheckbox,
  disableImport,
}) => {
  const [progress, setProgress] = useState(0);
  const progressRef = useRef();
  progressRef.current = progress;
  const [validationJobID, setValidationJobID] = useState(null);
  const jobIDRef = useRef();
  jobIDRef.current = validationJobID;

  const [status, setStatus] = useState(null);
  const [fileName, setFileName] = useState("");
  const [isDownloadingFile, setIsDownloadingFile] = useState(false);
  const [noMappingRulesModal, setNoMappingRulesModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  const [updateJobStatus] = useMutation(UPDATE_JOB_STATUS);

  useEffect(() => {
    if (importError) {
      let message = "Failed to import file. Please try again.";
      if (importError.message) {
        const parsedVal = deepParseJson(importError.message);
        message =
          parsedVal && typeof parsedVal === "object"
            ? parsedVal?.errorMessage || message
            : importError.message;
      }

      setStatus({ message });

      return;
    }

    if (validationError && fieldName !== IMPORT_TYPES.users) {
      let message = "Failed to validate file. Please try again.";
      if (validationError.message) {
        const parsedVal = deepParseJson(validationError.message);
        message =
          parsedVal && typeof parsedVal === "object"
            ? parsedVal?.errorMessage || message
            : validationError.message;
      } else if (typeof validationError === "string") {
        message = validationError;
      }

      setStatus({ message });

      return;
    }

    if (downloadErrorData?.error) {
      let message = "Failed to import cost centers. Please try again.";
      if (downloadErrorData?.error?.message) {
        const parsedVal = deepParseJson(downloadErrorData?.error?.message);
        message =
          parsedVal && typeof parsedVal === "object"
            ? parsedVal?.errorMessage || message
            : downloadErrorData.error.message;
      }

      setStatus({ message });

      return;
    }

    if (validationError?.code === CSV_CHAR_ERROR && validationError?.column) {
      const message = `Invalid request. The file contains invalid data in ${validationError?.column} column in row ${validationError?.lines}`;
      setStatus({ message });
      return;
    }

    setStatus(null);
  }, [importError, validationError, downloadErrorData, fieldName]);

  const setProgressTime = async (val, time = 200) => {
    setProgress(val);
    if (![0, 100].includes(val)) await sleep(time);
  };

  const flowTextObject = useMemo(
    () => getFlowText(fieldName, match?.path, isDownloadingFile),
    [fieldName, match.path, isDownloadingFile],
  );

  const handleDrop = async (files, navigate) => {
    resetErrors();

    if (files && files.length > 0) {
      const file = files[0];
      setStatus(null);
      await setProgressTime(0);
      setFileName(file?.name);
      navigate(1);
      try {
        const uriUpload = await uploading({
          file,
          setProgress: setProgressTime,
          setValidationJobID,
        });
        const fileHasVisibilityRules = uriUpload?.importListItemsWithVisibilityRules;
        if (
          typeof fileHasVisibilityRules === "boolean" &&
          setDisabledDeactivateVisibilityRulesCheckbox &&
          setDeactivateVisibilityRulesCheckbox
        ) {
          setDisabledDeactivateVisibilityRulesCheckbox(!fileHasVisibilityRules);
          if (!fileHasVisibilityRules) {
            setDeactivateVisibilityRulesCheckbox(false);
          }
        }
        setBucketInfo(uriUpload);
      } catch (err) {
        setStatus(err);
      } finally {
        await setProgressTime(100);
      }
    }
  };

  const onDropRejected = async (files, navigate) => {
    if (files && files.length > 0) {
      await setProgressTime(0);
      const file = files[0];
      setFileName(file?.name);
      navigate(1);
      await setProgressTime(1, 50);
      await setProgressTime(99, 500);
      setStatus({ message: "Invalid File Format" });
      await setProgressTime(100);
    }
  };

  const handleDownloadFile = async () => {
    if (validationError?.downloadURI) {
      fileDownloadFromURL(validationError.downloadURI);
    } else if (downloadErrorData?.error?.downloadURI) {
      fileDownloadFromURL(downloadErrorData?.error?.downloadURI);
    } else if (isDownloadEnabled) {
      try {
        setIsDownloadingFile(true);
        const response = await downloadAction();
        if (response.downloadURI) {
          fileDownloadFromURL(response.downloadURI);
        } else {
          fileDownload(response ? ["\ufeff", response] : "", flowTextObject.fileName, "text/csv");
        }
      } catch (err) {
        Notifier.notification({
          type: "error",
          ...flowTextObject.errorDownloading,
        });
        API.logError(API.LogLevel.error, {
          message: "Error while downloading file.",
          details: {
            error: err,
            fieldName,
          },
        });
      } finally {
        setIsDownloadingFile(false);
        setShowExportModal(false);
      }
    } else if (match?.path === EXPENSE_FIELDS_MAPPING_CONFIGURATION) {
      setNoMappingRulesModal(true);
    }
  };

  const onDownloadButtonClick = async () => {
    if (isExportModal) {
      setShowExportModal(true);
    } else {
      await handleDownloadFile();
    }
  };

  async function onCancelJob() {
    if (jobIDRef.current?.ID) {
      await updateJobStatus({
        variables: { id: jobIDRef.current.ID, status: "failed" },
      });
      setValidationJobID(null);
      setProgress(0);
    } else if (progressRef.current >= 0 && progressRef.current < 75) {
      await sleep(1000);
      await onCancelJob();
    }
  }

  const onCancel = () => {
    setFileName(null);
    setShowImportModal(false);
    setDeactivateItemsCheckbox(false);
    setManualImportLoadingState(false);
    if (setDisabledDeactivateVisibilityRulesCheckbox && setDeactivateVisibilityRulesCheckbox) {
      setDeactivateVisibilityRulesCheckbox(false);
      setDisabledDeactivateVisibilityRulesCheckbox(false);
    }
    resetErrors();
  };

  const resetErrors = () => {
    if (setValidationError) {
      setValidationError(null);
    }

    if (downloadErrorData?.error) {
      setImportDownloadErrorData(null);
    }

    if (importError) {
      setImportError(null);
    }
  };

  const renderWizard = () => (
    <Wizard>
      {[
        {
          content: (
            <SelectCSVFile
              flowTextObject={flowTextObject}
              onCancel={onCancel}
              handleDrop={handleDrop}
              onDropRejected={onDropRejected}
              setFileName={setFileName}
              setProgress={setProgressTime}
              setStatus={setStatus}
              deactivateExistingItems={deactivateExistingItems}
              setDeactivateItemsCheckbox={setDeactivateItemsCheckbox}
              deactivateVisibilityRules={deactivateVisibilityRules}
              setDeactivateVisibilityRulesCheckbox={setDeactivateVisibilityRulesCheckbox}
              disabledDeactivateVisibilityRulesCheckbox={disabledDeactivateVisibilityRulesCheckbox}
              handleDownloadFile={onDownloadButtonClick}
              isDownloadingFile={isDownloadingFile}
              match={match}
              showVisibilityRulesCheckbox={showVisibilityRulesCheckbox}
            />
          ),
        },
        {
          content: (
            <LoadCSVFile
              onCancel={onCancel}
              fileName={fileName}
              progress={progress}
              setFileName={setFileName}
              onCancelJob={onCancelJob}
            />
          ),
        },
        {
          content: (
            <ConfirmationCSVFile
              onCancel={onCancel}
              fileName={fileName}
              flowTextObject={flowTextObject}
              importAction={importAction}
              handleDrop={handleDrop}
              onDropRejected={onDropRejected}
              setFileName={setFileName}
              setProgress={setProgressTime}
              status={status}
              isLoading={isLoading}
              deactivateExistingItems={deactivateExistingItems}
              setDeactivateItemsCheckbox={setDeactivateItemsCheckbox}
              deactivateVisibilityRules={deactivateVisibilityRules}
              setDeactivateVisibilityRulesCheckbox={setDeactivateVisibilityRulesCheckbox}
              disabledDeactivateVisibilityRulesCheckbox={disabledDeactivateVisibilityRulesCheckbox}
              handleDownloadFile={onDownloadButtonClick}
              isDownloadingFile={isDownloadingFile}
              match={match}
              validationError={validationError}
              downloadErrorData={downloadErrorData}
              onRemoveFile={resetErrors}
              showVisibilityRulesCheckbox={showVisibilityRulesCheckbox}
            />
          ),
        },
      ]}
    </Wizard>
  );

  const renderNoMappingRulesModal = () => (
    <DownloadDisabledModal
      visible={noMappingRulesModal}
      title="No mapping rules have been configured"
      okText="Go to configuration"
      onOk={() => {
        onCancel();
        setNoMappingRulesModal(false);
      }}
      okButtonProps={{
        type: "primary",
      }}
      onCancel={() => {
        setNoMappingRulesModal(false);
      }}
      cancelButtonProps={{ type: "cancel" }}
    >
      Please go to the mapping configuration page to configure mapping rules. You can download the
      mapping rules once the rules have been configured.
    </DownloadDisabledModal>
  );

  return (
    <div className="inline-flex gap-2">
      {[COST_CENTERS, USERS, EXPENSE_TYPES, EXPENSE_FIELDS_EDIT].includes(match?.path) ? (
        <Button
          id="download-list-btn"
          variant="secondary"
          text="Download list"
          size={buttonSize}
          onClick={onDownloadButtonClick}
          disabled={isDownloadingFile && !showImportModal}
          isLoading={buttonLoading || (isDownloadingFile && !showImportModal)}
          type="button"
        />
      ) : null}
      <Button
        id="import-csv-btn"
        variant="secondary"
        text="Import CSV"
        size={buttonSize}
        onClick={() => {
          setShowImportModal(true);
        }}
        disabled={disableImport}
        isLoading={buttonLoading}
        type="button"
      />
      {showImportModal && (
        <ImportModal
          onCancel={onCancel}
          visible
          title={flowTextObject.title}
          footer={null}
          maskClosable={false}
        >
          {renderWizard()}
        </ImportModal>
      )}
      {showExportModal && (
        <Modal
          onCancel={() => {
            setShowExportModal(false);
            setIncludeVisibilityRules(false);
          }}
          visible
          title={flowTextObject.exportTitle}
          okText="Download"
          onOk={async () => {
            await handleDownloadFile();
            setIncludeVisibilityRules(false);
          }}
          okButtonProps={{
            loading: buttonLoading || (isDownloadingFile && !showImportModal),
          }}
        >
          <>
            {flowTextObject.exportSubTitle()}
            <IncludeVisibilityRulesCheckbox
              onChange={(e) => {
                setIncludeVisibilityRules(e.target.checked);
              }}
            >
              Include visibility rules
            </IncludeVisibilityRulesCheckbox>
          </>
        </Modal>
      )}
      {noMappingRulesModal && renderNoMappingRulesModal()}
    </div>
  );
};

ImportCSVModal.propTypes = {
  fieldName: PropTypes.string.isRequired,
  uploading: PropTypes.func,
  importAction: PropTypes.func,
  downloadAction: PropTypes.func,
  isLoading: PropTypes.bool,
  importError: PropTypes.object,
  setImportError: PropTypes.func,
  showImportModal: PropTypes.bool,
  setShowImportModal: PropTypes.func,
  setBucketInfo: PropTypes.func,
  deactivateExistingItems: PropTypes.bool,
  setDeactivateItemsCheckbox: PropTypes.func,
  deactivateVisibilityRules: PropTypes.bool,
  setDeactivateVisibilityRulesCheckbox: PropTypes.func,
  disabledDeactivateVisibilityRulesCheckbox: PropTypes.bool,
  setDisabledDeactivateVisibilityRulesCheckbox: PropTypes.func,
  isDownloadEnabled: PropTypes.bool,
  setManualImportLoadingState: PropTypes.func,
  setValidationError: PropTypes.func,
  setImportDownloadErrorData: PropTypes.func,
  match: PropTypes.shape({
    path: PropTypes.string,
  }),
  validationError: PropTypes.shape({
    downloadURI: PropTypes.string,
    message: PropTypes.string,
    code: PropTypes.string,
    column: PropTypes.string,
    lines: PropTypes.number,
  }),
  buttonSize: PropTypes.string,
  downloadErrorData: PropTypes.object,
  buttonLoading: PropTypes.bool,
  setIncludeVisibilityRules: PropTypes.func,
  isExportModal: PropTypes.bool,
  showVisibilityRulesCheckbox: PropTypes.bool,
  disableImport: PropTypes.bool,
};

export default withRouter(withAuthUser(ImportCSVModal));
