import { useCallback, useEffect, useRef, useState } from "react";
import { intersectionWith } from "lodash";
import PropTypes from "prop-types";

import { Button, Steps, Wizard } from "@core/ui-legacy";

import useERPCostCentersImport from "../../../common/useERPCostCentersImport";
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
import ERPReviewImportCostCentersStep from "./ERPReviewImportCostCentersStep";
import ERPSelectCostCentersStep from "./ERPSelectCostCentersStep";

let importReportStatus = {};

const ERPCostCentersWizard = ({
  connector,
  costCenterSource,
  onImportCancel,
  onImportFinished,
}) => {
  const wizRef = useRef(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [importERPCostCenters, { isImporting }, { erpCostCenters, root, loading, error }] =
    useERPCostCentersImport({
      onImportComplete: (reportStatus) => {
        importReportStatus = reportStatus;
        setCurrentStep(2);
      },
    });

  const [importSyncErrorModal, setImportSyncErrorModal] = useState({});
  const [selectedCostCenters, setSelectedCostCenters] = useState([]);
  const [nextMsgTooltip, handleSelectedItemsChange] = useTooltipMessage(costCenterSource.plural);
  const { showImportSyncErrorModal } = importSyncErrorModal;

  // Unmount
  useEffect(
    () => () => {
      importReportStatus = {};
    },
    [],
  );

  const handleOnStepChanged = useCallback((s) => setCurrentStep(s), []);
  const { total, successCount, errorCount } = importReportStatus;

  const handleOnCostCentersSelected = useCallback(
    (ccIds, hasKeysNotSync = true) => {
      const selectedItems = intersectionWith(erpCostCenters, ccIds, (a, b) => a.ID === b);
      setSelectedCostCenters(selectedItems);
      handleSelectedItemsChange(selectedItems, hasKeysNotSync);
    },
    [erpCostCenters, handleSelectedItemsChange],
  );

  if (error) return <ComponentError size="large" />;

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
          key="erp-import-cost-centers-cancel-btn"
          id="erp-import-cost-centers-cancel-btn"
          type="link"
          size="large"
          disabled={isImporting}
          onClick={onImportCancel}
        >
          Cancel
        </CancelBtn>,
      );
    }

    const isNextStepAvailable =
      (selectedCostCenters.length === 1 && selectedCostCenters[0].ID !== root.ID) ||
      selectedCostCenters.length > 1;

    if (currentStep === 0) {
      actions.push(
        <TooltipStyled
          key="erp-import-cost-centers-next-btn"
          title={nextMsgTooltip}
          getPopupContainer={(triggerNode) => triggerNode}
          placement="topLeft"
        >
          <NextButton
            id="erp-import-cost-centers-next-btn"
            type="primary"
            size="large"
            disabled={!isNextStepAvailable}
            onClick={() =>
              isNextStepAvailable &&
              wizRef.current.nextStep({
                selectedCostCenterIds: selectedCostCenters.map((c) => c.ID),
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
          key="erp-import-cost-centers-back-btn"
          id="erp-import-cost-centers-back-btn"
          type="tertiary"
          size="large"
          disabled={isImporting}
          onClick={() =>
            wizRef.current.previousStep({
              selectedCostCenterIds: selectedCostCenters.map((c) => c.ID),
            })
          }
        >
          Back
        </Button>,
        <Button
          key="erp-import-cost-centers-import-btn"
          id="erp-import-cost-centers-import-btn"
          type="primary"
          size="large"
          loading={isImporting}
          disabled={isImporting}
          onClick={() => importERPCostCenters(selectedCostCenters)}
        >
          {isImporting ? "Importing" : "Start Import"}
        </Button>,
      );
    }
    if (currentStep === 2) {
      actions.push(
        <FinishBtn
          key="erp-import-cost-centers-finish-btn"
          id="erp-import-cost-centers-finish-btn"
          data-testid="erp-import-cost-centers-finish-btn"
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
            description={`Choose ${costCenterSource.plural} to import as cost centers`}
          />
          <Step
            data-testid="review-step"
            title="Review & Import"
            description="Review and finalize import"
          />
          <Step data-testid="finish-step" title="Finish" />
        </Steps>
      </Sider>
      <Layout>
        <Layout.Content>
          <Wizard ref={wizRef} onStepChanged={handleOnStepChanged}>
            {[
              {
                content: (
                  <ERPSelectCostCentersStep
                    costCenters={erpCostCenters}
                    costCenterSource={costCenterSource}
                    connector={connector}
                    loading={loading}
                    onSelectionChanged={handleOnCostCentersSelected}
                  />
                ),
              },
              {
                content: (
                  <ERPReviewImportCostCentersStep
                    costCenters={erpCostCenters}
                    costCenterSource={costCenterSource}
                    connector={connector}
                  />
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

ERPCostCentersWizard.propTypes = {
  costCenterSource: PropTypes.object,
  connector: PropTypes.object.isRequired,
  onImportCancel: PropTypes.func,
  onImportFinished: PropTypes.func,
};

export default ERPCostCentersWizard;
