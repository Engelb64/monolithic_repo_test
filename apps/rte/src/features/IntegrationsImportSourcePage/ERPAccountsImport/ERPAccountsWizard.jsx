import { useCallback, useEffect, useRef, useState } from "react";
import { intersectionWith } from "lodash";
import PropTypes from "prop-types";

import { Button, Steps, Wizard } from "@core/ui-legacy";

import useERPAccountsImport from "../../../common/useERPAccountsImport";
import ComponentError from "../../../components/ComponentError";
import { ErrorIcon, SuccessIcon } from "../../../components/ProgressStatusIcons";
import ImportFinishedErrorModal from "../ImportFinishedErrorModal";
import {
  CancelBtn,
  FinishBtn,
  FooterToolbarStyled,
  Layout,
  NextButton,
  ReportStatusMessage,
  Sider,
  Step,
  TooltipStyled,
  WrapActionList,
} from "../StyledComponents";
import { useTooltipMessage } from "../useTooltipMessage";
import ERPReviewImportAccountsStep from "./ERPReviewImportAccountsStep";
import ERPSelectAccountsStep from "./ERPSelectAccountsStep";

let showSynced = false;
let importReportStatus = {};

const ERPAccountsWizard = ({ connector, onImportCancel, onImportFinished }) => {
  const wizRef = useRef(null);

  const [currentStep, setCurrentStep] = useState(0);
  const [selectedAccounts, setSelectedAccounts] = useState([]);
  const [importERPAccounts, { isImporting }, { erpAccounts, loading, error }] =
    useERPAccountsImport({
      onImportComplete: (reportStatus) => {
        importReportStatus = reportStatus;
        setCurrentStep(2);
      },
    });
  const [nextMsgTooltip, handleSelectedItemsChange] = useTooltipMessage("accounts");

  const [importSyncErrorModal, setImportSyncErrorModal] = useState({});
  const { showImportSyncErrorModal } = importSyncErrorModal;

  // Unmount
  useEffect(
    () => () => {
      showSynced = false;
      importReportStatus = {};
    },
    [],
  );

  const handleOnStepChanged = useCallback((s) => setCurrentStep(s), []);
  const { total, successCount, errorCount } = importReportStatus;

  const handleOnAccountsSelected = useCallback(
    (ids, hasKeysNotSync = true) => {
      const selectedItems = intersectionWith(erpAccounts, ids, (a, b) => a.ID === b);
      setSelectedAccounts(selectedItems);
      handleSelectedItemsChange(selectedItems, hasKeysNotSync);
    },
    [erpAccounts, handleSelectedItemsChange],
  );

  if (error) return <ComponentError size="large" />;

  const handledOnShowSyncedToggled = (show) => {
    showSynced = show;
  };

  const handleCancel = () => {
    setImportSyncErrorModal({ showImportSyncErrorModal: false });
    setCurrentStep(1);
  };

  const handleFinishImport = () => {
    if (errorCount > 0) {
      setImportSyncErrorModal({ showImportSyncErrorModal: true });
    } else {
      onImportFinished();
    }
  };

  const renderActions = () => {
    const actions = [];
    if (currentStep !== 2) {
      actions.push(
        <CancelBtn
          key="erp-import-accounts-cancel-btn"
          id="erp-import-accounts-cancel-btn"
          data-testid="erp-import-accounts-cancel-btn"
          type="link"
          size="large"
          disabled={isImporting}
          onClick={onImportCancel}
        >
          Cancel
        </CancelBtn>,
      );
    }

    if (currentStep === 0) {
      actions.push(
        <TooltipStyled
          key="erp-import-accounts-next-btn"
          title={nextMsgTooltip}
          getPopupContainer={(triggerNode) => triggerNode}
          placement="topLeft"
        >
          <NextButton
            id="erp-import-accounts-next-btn"
            type="primary"
            size="large"
            disabled={!selectedAccounts.length}
            onClick={() =>
              wizRef.current.nextStep({
                selectedAccountsIds: selectedAccounts.map((c) => c.ID),
              })
            }
          >
            Next
          </NextButton>
        </TooltipStyled>,
      );
    }
    if (currentStep === 1) {
      actions.push(
        <Button
          key="erp-import-accounts-back-btn"
          id="erp-import-accounts-back-btn"
          data-testid="erp-import-accounts-back-btn"
          type="tertiary"
          size="large"
          disabled={isImporting}
          onClick={() =>
            wizRef.current.previousStep({
              selectedAccountsIds: selectedAccounts.map((c) => c.ID),
              showSynced,
            })
          }
        >
          Back
        </Button>,
        <Button
          key="erp-import-accounts-import-btn"
          id="erp-import-accounts-import-btn"
          data-testid="erp-import-accounts-import-btn"
          type="primary"
          size="large"
          loading={isImporting}
          disabled={isImporting}
          onClick={() => importERPAccounts(selectedAccounts)}
        >
          {isImporting ? "Importing" : "Start Import"}
        </Button>,
      );
    }
    if (currentStep === 2) {
      actions.push(
        <FinishBtn
          key="erp-import-accounts-finish-btn"
          id="erp-import-accounts-finish-btn"
          data-testid="erp-import-accounts-finish-btn"
          type="primary"
          size="large"
          onClick={handleFinishImport}
        >
          Finish
        </FinishBtn>,
        <span key="erp-import-success-report-message">
          <SuccessIcon />
          <ReportStatusMessage>
            Successfully imported {successCount} of {total} entries
          </ReportStatusMessage>
        </span>,
      );
      if (errorCount) {
        actions.push(
          <span key="erp-import-error-report-message">
            <ErrorIcon />
            <ReportStatusMessage>
              {errorCount > 1 ? `There were ${errorCount} errors` : `There was ${errorCount} error`}
            </ReportStatusMessage>
          </span>,
        );
      }
    }
    return actions;
  };

  return (
    <Layout>
      <Sider width={224}>
        <Steps direction="vertical" current={currentStep} progressDot>
          <Step
            data-testid="select-step"
            title="Select"
            description="Choose accounts to import as expense types"
          />
          <Step title="Review & Import" description="Review and finalize import" />
          <Step data-testid="finish-step" title="Finish" />
        </Steps>
      </Sider>
      <Layout>
        <Layout.Content>
          <Wizard ref={wizRef} onStepChanged={handleOnStepChanged}>
            {[
              {
                content: (
                  <ERPSelectAccountsStep
                    accounts={erpAccounts}
                    loading={loading}
                    connector={connector}
                    onSelectionChanged={handleOnAccountsSelected}
                    onShowSyncedToggled={handledOnShowSyncedToggled}
                  />
                ),
              },
              {
                content: (
                  <ERPReviewImportAccountsStep accounts={erpAccounts} connector={connector} />
                ),
              },
            ]}
          </Wizard>
        </Layout.Content>
      </Layout>
      <FooterToolbarStyled>
        <WrapActionList>{renderActions()}</WrapActionList>
      </FooterToolbarStyled>
      {showImportSyncErrorModal && (
        <ImportFinishedErrorModal
          errorCount={errorCount}
          onImportFinished={onImportFinished}
          onClose={handleCancel}
        />
      )}
    </Layout>
  );
};

ERPAccountsWizard.propTypes = {
  connector: PropTypes.object.isRequired,
  onImportCancel: PropTypes.func,
  onImportFinished: PropTypes.func,
};

export default ERPAccountsWizard;
