import { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Button } from "@core/ui";
import { Heading, Notifier, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import Section from "../../../components/Section";
import { UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY } from "../../../services/graphql/mutations";
import API from "../../../services/rest/api";
import CancelPaymentScheduleEditModal from "./CancelPaymentScheduleEditModal";
import ChangeReimbursementPolicyModal from "./ChangeReimbursementPolicyModal";
import ReimbursementPolicyForm, {
  CADENCE_DAILY,
  CADENCE_MONTHLY,
  CADENCE_SEMI_MONTHLY,
  CADENCE_WEEKLY,
  decorateNumber,
  MONTHLY_MIN,
  SEMI_FIRST,
  SEMI_LAST,
  weeklyOptions,
} from "./ReimbursementPolicyForm";

const SectionStyled = styled(Section)`
  border-radius: 8px;
  border: 1px solid ${Colors.lunar_gray};
  background: ${Colors.bg_gray};
  padding: 1.5rem;
`;

const TopSection = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;

  /* This is the height of a button, it is defined in px. */
  min-height: 40px;
  margin-bottom: 0.5rem;
`;

const getNameOfDay = (weekValue) => weeklyOptions.find(({ value }) => weekValue === value)?.label;

const ReimbursementPolicy = ({
  hasVerifiedBankAccount,
  isDailyScheduleAllowed,
  isDirectPolicyEnabled,
  loading,
  orgID,
  paymentSchedule,
  refetchOrgDwollaCustomerInfo,
  selectedPolicy,
  setSelectedPolicy,
  disabled,
}) => {
  const [isPolicyBeingEdited, setIsPolicyBeingEdited] = useState(false);
  const [scheduleCadence, setScheduleCadence] = useState(
    paymentSchedule?.cadence ?? CADENCE_SEMI_MONTHLY,
  );
  const [weeklyValue, setWeeklyValue] = useState();
  const [semiMonthlyValue, setSemiMonthlyValue] = useState(SEMI_FIRST);
  const [monthlyValue, setMonthlyValue] = useState();
  const [isReimbursementPolicyChangeModalOpen, setIsReimbursementPolicyChangeModalOpen] =
    useState(false);
  const [isCancelModalVisible, setIsCancelModalVisible] = useState(false);

  const loadSchedule = useCallback(() => {
    if (paymentSchedule) {
      switch (paymentSchedule.cadence) {
        case SEMI_FIRST:
        case SEMI_LAST:
          setScheduleCadence(CADENCE_SEMI_MONTHLY);
          setSemiMonthlyValue(paymentSchedule.cadence);
          break;
        case CADENCE_WEEKLY:
          setScheduleCadence(paymentSchedule.cadence);
          setWeeklyValue(paymentSchedule.value);
          break;
        case CADENCE_MONTHLY:
          setScheduleCadence(paymentSchedule.cadence);
          setMonthlyValue(paymentSchedule.value);
          break;
        default:
          setScheduleCadence(paymentSchedule.cadence);
          break;
      }
    }
  }, [paymentSchedule, setScheduleCadence, setSemiMonthlyValue, setWeeklyValue]);

  const handleDiscardChanges = () => {
    // Reset to default values
    setScheduleCadence(paymentSchedule?.cadence ?? CADENCE_SEMI_MONTHLY);
    setWeeklyValue();
    setMonthlyValue();
    setSelectedPolicy(isDirectPolicyEnabled);
    loadSchedule();

    setIsCancelModalVisible(false);
    setIsPolicyBeingEdited(false);
  };

  const handleCancel = () => {
    setIsCancelModalVisible(false);
  };

  const getSuccessMessage = () => {
    if (selectedPolicy !== isDirectPolicyEnabled) {
      return selectedPolicy ? "Direct Policy Enabled" : "Indirect Policy Enabled";
    }

    return "Changes saved";
  };

  const getSuccessDescription = () => {
    if (selectedPolicy !== isDirectPolicyEnabled) {
      return selectedPolicy
        ? "Users will be prompted to connect their personal bank accounts before creating or submitting out of pocket expenses."
        : "Users will not be reimbursed for out of pocket expenses by way of an ACH transfer through Center.";
    }

    return "Changes to the reimbursement settings have been saved.";
  };

  const [updateDirectReimbursementOrgPolicy, { loading: updatePolicyLoading }] = useMutation(
    UPDATE_DIRECT_REIMBURSEMENT_ORG_POLICY,
    {
      onCompleted: async () => {
        Notifier.notification({
          type: "success",
          message: getSuccessMessage(),
          description: getSuccessDescription(),
        });

        await refetchOrgDwollaCustomerInfo();
      },
      onError: (err) => {
        Notifier.notification({
          type: "error",
          message: "Error saving changes",
          description: "There was an error saving the changes. Please try again.",
        });

        API.logError(API.LogLevel.error, {
          message: "updateDirectReimbursementOrgPolicy GraphQL error",
          details: {
            error: err,
          },
        });
      },
    },
  );

  useEffect(() => {
    // if there are pre-exising payment schedule settings, load
    // those as well.
    if (paymentSchedule == null) return;

    loadSchedule();
  }, [loadSchedule, paymentSchedule]);

  const semiValueToDescription = () => {
    if (semiMonthlyValue === SEMI_FIRST) return "1st and 15th days of each month";
    return "15th and last days of each month";
  };

  // Assemble the users current selections into an object which contains the values
  // that can be sent to the cloud, and a description that can be displayed to the
  // user.
  const buildSelectedSchedule = () => {
    const result = { cadence: scheduleCadence, description: "" };
    switch (scheduleCadence) {
      case CADENCE_DAILY:
        result.cadence = CADENCE_DAILY;
        result.description = "Transfers occur daily at the end of the day: 2PM CST";
        break;

      case CADENCE_WEEKLY:
        result.cadence = CADENCE_WEEKLY;
        result.value = weeklyValue;
        result.description = `Transfers occur every week on ${
          getNameOfDay(weeklyValue) ? `${getNameOfDay(weeklyValue)}.` : "..."
        }`;
        break;

      case CADENCE_SEMI_MONTHLY:
        // The cloud does not have a specific semi monthly cadence, instead, it has cadences for
        // first and 15th and 15th and last. It does not require a value.
        result.cadence = semiMonthlyValue;
        result.description = `Transfers occur on the ${semiValueToDescription() ?? "..."}.`;
        break;

      case CADENCE_MONTHLY:
        result.cadence = CADENCE_MONTHLY;
        result.value = monthlyValue;
        result.description = `Transfers occur on the ${
          monthlyValue ? decorateNumber(monthlyValue) : "..."
        } day of each month${
          monthlyValue > MONTHLY_MIN ? " or the last day of months with fewer days" : ""
        }.`;
        break;

      default:
        result.description = "";
        break;
    }

    return result;
  };

  const selectedPaymentSchedule = buildSelectedSchedule();

  const handleReimbursementPolicyChange = async () => {
    const variables = {
      orgID,
      isDirectReimbursable: selectedPolicy,
      paymentSchedule: selectedPolicy
        ? {
            cadence: selectedPaymentSchedule.cadence,
            value: selectedPaymentSchedule.value,
          }
        : null,
    };

    variables.paymentSchedule = selectedPolicy
      ? {
          cadence: selectedPaymentSchedule.cadence,
          value: selectedPaymentSchedule.value,
        }
      : null;

    await updateDirectReimbursementOrgPolicy({
      variables,
    });

    setIsReimbursementPolicyChangeModalOpen(false);
    setIsPolicyBeingEdited(false);
  };

  const detectScheduleUpdate = () => {
    // Initial paymentSchedule is null when Org in Direct Policy first Enables web.ui.reimbursements.scheduler FF.
    // Condition will enable Update button when other cadence options are selected.
    if (
      paymentSchedule === null &&
      scheduleCadence === "semiMonthly" &&
      selectedPaymentSchedule.cadence === "firstAndFifteenth"
    )
      return false;

    // make sure that if these are undefined, they are null (null !== udnefined and our linter doesn't like !=)
    const selectedCadence = selectedPaymentSchedule.cadence ?? null;
    const currentCadence = paymentSchedule?.cadence ?? null;
    const selectedValue = selectedPaymentSchedule.value ?? null;
    const currentValue = paymentSchedule?.value ?? null;

    const isCadenceUpdated = selectedCadence !== currentCadence;
    const isValueUpdated = selectedValue !== currentValue;

    return isCadenceUpdated || isValueUpdated;
  };

  const PolicySectionContent = () => {
    if (isPolicyBeingEdited) {
      return (
        <ReimbursementPolicyForm
          id="policy-form"
          cadenceDescription={selectedPaymentSchedule.description}
          isPaymentScheduleUpdated={detectScheduleUpdate()}
          handleReimbursementPolicyChange={handleReimbursementPolicyChange}
          hasVerifiedBankAccount={hasVerifiedBankAccount}
          loading={updatePolicyLoading}
          monthlyValue={monthlyValue}
          isDailyScheduleAllowed={isDailyScheduleAllowed}
          isDirectPolicyEnabled={isDirectPolicyEnabled}
          reimbursementCadence={scheduleCadence}
          selectedPolicy={selectedPolicy}
          semiMonthlyValue={semiMonthlyValue}
          setMonthlyValue={setMonthlyValue}
          setReimbursementCadence={setScheduleCadence}
          setSelectedPolicy={setSelectedPolicy}
          setIsReimbursementPolicyChangeModalOpen={setIsReimbursementPolicyChangeModalOpen}
          setSemiMonthlyValue={setSemiMonthlyValue}
          setWeeklyValue={setWeeklyValue}
          weeklyValue={weeklyValue}
        />
      );
    }
    return (
      <Spin spinning={loading} blur>
        <Heading as="h5">Policy</Heading>
        {isDirectPolicyEnabled ? (
          <>
            Direct Reimbursement
            <Heading as="h6">Frequency</Heading>
            {selectedPaymentSchedule.description}
          </>
        ) : (
          "Indirect Reimbursement"
        )}
      </Spin>
    );
  };

  return (
    <>
      <SectionStyled>
        <TopSection>
          <Heading as="h4">Settings</Heading>
          <Button
            id={isPolicyBeingEdited ? "cancel-edit-policy-btn" : "edit-policy-btn"}
            key={isPolicyBeingEdited ? "cancel-edit-policy-btn" : "edit-policy-btn"}
            size="large"
            variant="secondary"
            type="button"
            disabled={loading || disabled}
            onClick={() => {
              if (isPolicyBeingEdited) {
                const policyUpdate = selectedPolicy !== isDirectPolicyEnabled;
                const scheduleUpdate = detectScheduleUpdate();

                if (policyUpdate || scheduleUpdate) {
                  setIsCancelModalVisible(true);
                } else {
                  setSelectedPolicy(isDirectPolicyEnabled);
                  setIsPolicyBeingEdited(!isPolicyBeingEdited);
                }
              } else {
                setIsPolicyBeingEdited(!isPolicyBeingEdited);
              }
            }}
            text={isPolicyBeingEdited ? "Cancel" : "Edit"}
          />
        </TopSection>
        <PolicySectionContent />
        {isReimbursementPolicyChangeModalOpen && (
          <ChangeReimbursementPolicyModal
            orgID={orgID}
            selectedPolicy={selectedPolicy}
            handleReimbursementPolicyChange={handleReimbursementPolicyChange}
            setIsReimbursementPolicyChangeModalOpen={setIsReimbursementPolicyChangeModalOpen}
          />
        )}
      </SectionStyled>
      <CancelPaymentScheduleEditModal
        isVisible={isCancelModalVisible}
        handleDiscardChanges={handleDiscardChanges}
        handleCancel={handleCancel}
      />
    </>
  );
};

ReimbursementPolicy.propTypes = {
  hasVerifiedBankAccount: PropTypes.bool.isRequired,
  isDailyScheduleAllowed: PropTypes.bool.isRequired,
  isDirectPolicyEnabled: PropTypes.bool.isRequired,
  loading: PropTypes.bool.isRequired,
  orgID: PropTypes.string.isRequired,
  paymentSchedule: PropTypes.object,
  refetchOrgDwollaCustomerInfo: PropTypes.func.isRequired,
  selectedPolicy: PropTypes.bool.isRequired,
  setSelectedPolicy: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

export default ReimbursementPolicy;
