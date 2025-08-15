import { useCallback, useEffect, useMemo, useState } from "react";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import { Prompt } from "react-router-dom";
import styled from "styled-components";

import { Button, Icon, Modal, Notifier, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useFieldMappingRule from "../../../common/useFieldMappingRule";
import { sleep } from "../../../utils";
import { constructRoute, EXPENSE_FIELDS_EDIT } from "../../../utils/routes";
import skeletonProps from "../../Forms/skeleton";
import SimpleButton from "../../Link";
import MappingConfigurationForm from "./MappingConfigurationForm";

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const SimpleButtonStyled = styled(SimpleButton)`
  float: left;
  margin-top: 5px;
  cursor: pointer;
`;

const MappingConfigurationFormWrapper = ({ expenseField, history, isChangeRuleProgress }) => {
  const { ID } = expenseField || {};

  const [showRuleChangesModal, setShowRuleChangesModal] = useState(false);
  const [showHasInvalidDataModal, setShowHasInvalidDataModal] = useState(false);
  const [ruleHasChanges, setRuleHasChanges] = useState(false);
  const [ruleFormValues, setRuleFormValues] = useState(null);
  const [isNavigationUnblocked, setIsNavigationUnblocked] = useState(false);
  const [lastLocation, setLastLocation] = useState(null);
  const [saveLoader, setSaveLoader] = useState(false);

  const goToPrevPage = useCallback(() => {
    history.replace(
      constructRoute(EXPENSE_FIELDS_EDIT, {
        id: ID,
      }),
    );
  }, [ID, history]);

  const handleSaveData = useCallback(
    (isDataInvalid) => {
      if (isDataInvalid) {
        setShowHasInvalidDataModal(isDataInvalid);
      } else {
        goToPrevPage();
      }
    },
    [goToPrevPage],
  );

  const {
    loading: ruleLoading,
    updating: ruleUpdating,
    mappingRuleDefaultValue,
    saveRule,
  } = useFieldMappingRule(expenseField, {
    handleSaveData,
  });

  const mappingRuleToEdit = useMemo(
    () => ({
      defaultValue: mappingRuleDefaultValue,
    }),
    [mappingRuleDefaultValue],
  );

  useEffect(() => {
    if (isNavigationUnblocked && lastLocation) {
      history.replace(lastLocation.pathname);
    }
  }, [isNavigationUnblocked, history, lastLocation]);

  const handleFormChanges = (formValues, changedFields) => {
    if (!isEmpty(changedFields) && Object.values(changedFields).some(Boolean)) {
      // form is changed
      setRuleFormValues(formValues);
      setRuleHasChanges(true);
    } else {
      setRuleHasChanges(false);
    }
  };

  const handleSubmit = async (formValues) => {
    setSaveLoader(true);
    if (isChangeRuleProgress.current) {
      await sleep(1000);
      await handleSubmit(formValues);
    } else {
      setIsNavigationUnblocked(true);
      try {
        await saveRule(formValues, isChangeRuleProgress.current);
      } catch {
        Notifier.notification({
          type: "error",
          message: "Mapping configuration rule",
          description: "Failed to save mapping rule. Please try again.",
        });
      } finally {
        setSaveLoader(false);
      }
    }
  };

  const handleUnblockNavigation = () => {
    setIsNavigationUnblocked(true);
    setShowRuleChangesModal(false);
  };

  const handleBlockNavigation = (nextLocation) => {
    if (!isNavigationUnblocked) {
      setShowRuleChangesModal(true);
      setLastLocation(nextLocation);
      return false;
    }
    return true;
  };

  const getUnsavedChangesModal = () => [
    <SimpleButtonStyled
      id="continue-editing-form-btn"
      key="continue-editing-form-btn"
      data-testid="continue-editing-form-btn"
      onClick={() => setShowRuleChangesModal(false)}
    >
      Remain on page
    </SimpleButtonStyled>,
    <Button
      ghost
      id="confirm-discard-changes-btn"
      key="confirm-discard-changes-btn"
      data-testid="confirm-discard-changes-btn"
      type="danger"
      onClick={handleUnblockNavigation}
    >
      Discard changes
    </Button>,
    <Button
      id="save-form-and-exit-btn"
      key="save-form-and-exit-btn"
      data-testid="save-form-and-exit-btn"
      type="primary"
      onClick={() => handleSubmit(ruleFormValues)}
    >
      Save and continue
    </Button>,
  ];

  const getHasInvalidDataTitle = () => (
    <>
      <Icon
        type="exclamation-circle"
        theme="filled"
        style={{ color: Colors.danger_red, marginRight: "0.5rem" }}
      />
      Resolve mapping row errors
    </>
  );

  const getContainInvalidDataModal = () => [
    <SimpleButtonStyled
      id="continue-editing-form-btn"
      key="continue-editing-form-btn"
      data-testid="continue-editing-form-btn"
      onClick={() => setShowHasInvalidDataModal(false)}
    >
      Remain on page
    </SimpleButtonStyled>,
    <Button
      id="save-form-and-exit-btn"
      key="save-form-and-exit-btn"
      data-testid="save-form-and-exit-btn"
      type="primary"
      onClick={goToPrevPage}
    >
      Save and continue
    </Button>,
  ];

  return (
    <SkeletonStyled loading={ruleLoading} active paragraph={skeletonProps}>
      <MappingConfigurationForm
        expenseField={expenseField}
        mappingRule={mappingRuleToEdit}
        loading={ruleUpdating || saveLoader}
        onSubmit={handleSubmit}
        onCancel={goToPrevPage}
        onChange={handleFormChanges}
      />
      <Modal
        visible={showRuleChangesModal}
        width="35rem"
        title="Unsaved changes"
        footer={getUnsavedChangesModal()}
      >
        You have unsaved changes made to this page which will be lost if you navigate away. Would
        you like to continue editing?
      </Modal>
      <Modal
        visible={showHasInvalidDataModal}
        width="35rem"
        title={getHasInvalidDataTitle()}
        type="ERROR"
        footer={getContainInvalidDataModal()}
      >
        Errors were found on the mapping table. These mapping rules will not yield consistent
        results until they are corrected.
      </Modal>
      <Prompt when={ruleHasChanges} message={handleBlockNavigation} />
    </SkeletonStyled>
  );
};

MappingConfigurationFormWrapper.propTypes = {
  expenseField: PropTypes.shape({
    ID: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    property: PropTypes.string.isRequired,
    defaultValue: PropTypes.string,
    valuesQuery: PropTypes.shape({
      optionKey: PropTypes.string,
      optionValue: PropTypes.string,
      queryDataField: PropTypes.string,
      query: PropTypes.any,
      variables: PropTypes.any,
      serverSearchKey: PropTypes.string,
    }),
    mappingRuleID: PropTypes.string,
    useMultiSetMap: PropTypes.bool,
  }),
  isChangeRuleProgress: PropTypes.shape({ current: PropTypes.bool }),
  history: PropTypes.object,
};

export default MappingConfigurationFormWrapper;
