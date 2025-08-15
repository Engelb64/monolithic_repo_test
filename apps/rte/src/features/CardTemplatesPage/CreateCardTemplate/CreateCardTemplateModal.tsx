import { Fragment, useState } from "react";
import { useHistory } from "react-router-dom";
import { toast } from "sonner";

import type { CardMerchantRules, CardTemplate } from "@core/card-templates-sdk";
import { CadenceCycleMonthDays, type TCadence, type TCardBehavior } from "@core/cards-sdk";
import { Button, Modal, Text } from "@core/ui";

import CardControlsStep from "../../../components/AdvancedCardControl/CardControlsStep";
import {
  useCardControlsValidation,
  useMerchantRulesValidation,
} from "../../../components/AdvancedCardControl/hooks/useValidation";
import MerchantRulesStep from "../../../components/AdvancedCardControl/MerchantRulesStep";
import { showErrorToast, showLoadingToast, showSuccessToast } from "../../../components/Toast";
import { createCardTemplate } from "../../../services/rest/cardTemplates/api";
import { CARD_TEMPLATE_DETAILS, constructRoute } from "../../../utils/routes";
import CardBehaviorStep from "./CardBehaviorStep";

type CreateCardTemplateModalProps = {
  closeModal: () => void;
  isOpen: boolean;
};

const CreateCardTemplateModal = ({ isOpen, closeModal }: CreateCardTemplateModalProps) => {
  const history = useHistory();
  const [currentStep, setCurrentStep] = useState(0);
  const handleNextStep = () => setCurrentStep((prev) => prev + 1);
  const handlePrevStep = () => setCurrentStep((prev) => prev - 1);
  const [cardBehavior, setCardBehavior] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [frequency, setFrequency] = useState<TCadence>(CadenceCycleMonthDays[1]);
  const [totalCardLimit, setTotalCardLimit] = useState<number | undefined>();
  const [maxDailyLimit, setMaxDailyLimit] = useState<number | undefined>();
  const [singleTransactionLimit, setSingleTransactionLimit] = useState<number | undefined>();
  const [merchantRules, setMerchantRules] = useState<CardMerchantRules>({
    enabled: true,
    limit: [],
  });
  const [isDiscardChangesModalOpen, setIsDiscardChangesModalOpen] = useState(false);
  const [isEmptyControlsModalOpen, setIsEmptyControlsModalOpen] = useState(false);
  const [isResetFrequencyControlsOpen, setIsResetFrequencyControlsOpen] = useState(true);
  const [isCardLimitControlsOpen, setIsCardLimitControlsOpen] = useState(true);
  const [isCreateTemplateInProgress, setIsCreateTemplateInProgress] = useState(false);
  const { errors: cardControlsErrors, validateFields: validateCardControlsFields } =
    useCardControlsValidation();
  const { errors: merchantRulesErrors, validateFields: validateMerchantRulesFields } =
    useMerchantRulesValidation();

  const selectCardBehavior = (newCardBehavior: TCardBehavior) => {
    setCardBehavior(newCardBehavior);
    handleNextStep();
  };

  const handleCardControlsStep = () => {
    if (
      validateCardControlsFields({
        title: templateName,
        isResetFrequencyControlsOpen,
        isCardLimitControlsOpen,
        totalCardLimit,
        maxDailyLimit,
        singleTransactionLimit,
      })
    ) {
      handleNextStep();
    }
  };

  const resetValues = () => {
    setCurrentStep(0);
    setCardBehavior("");
    setTemplateName("");
    setTemplateDescription("");
    setFrequency(CadenceCycleMonthDays[1]);
    setTotalCardLimit(undefined);
    setMaxDailyLimit(undefined);
    setSingleTransactionLimit(undefined);
  };

  const closeAllModals = () => {
    resetValues();
    setIsDiscardChangesModalOpen(false);
    setIsEmptyControlsModalOpen(false);
    closeModal();
  };

  const createTemplate = (skipEmptyControlsValidation = false) => {
    if (skipEmptyControlsValidation) {
      setIsEmptyControlsModalOpen(false);
    }

    if (
      !skipEmptyControlsValidation &&
      merchantRules?.limit?.length === 0 &&
      !merchantRules.restrict
    ) {
      setIsEmptyControlsModalOpen(true);
      return;
    }

    if (validateMerchantRulesFields({ merchantRules })) {
      setIsCreateTemplateInProgress(true);
      showLoadingToast("Creating card template");
      createCardTemplate({
        template: {
          name: templateName,
          description: templateDescription,
          isDefault: false,
          cardBehavior: cardBehavior as CardTemplate["cardBehavior"],
          cadence: frequency,
          cardLimit: totalCardLimit,
          dailyLimit: frequency === "daily" ? undefined : maxDailyLimit,
          transactionLimit: singleTransactionLimit,
          rules: merchantRules,
        },
      })
        // eslint-disable-next-line promise/prefer-await-to-then
        .then((template) => {
          setIsCreateTemplateInProgress(false);
          toast.dismiss();
          showSuccessToast("Card template created", "success-500");
          closeAllModals();
          history.push(
            constructRoute(CARD_TEMPLATE_DETAILS, {
              id: (template as CardTemplate).ID,
            }),
          );
        })
        // eslint-disable-next-line promise/prefer-await-to-then
        .catch(() => {
          setIsCreateTemplateInProgress(false);
          toast.dismiss();
          showErrorToast("Error creating the template. Please try again later");
        });
    }
  };

  return (
    <>
      <Modal
        width="full"
        height="full"
        layout="horizontal"
        open={isOpen}
        title="Create Card Template"
        closeModal={() => setIsDiscardChangesModalOpen(true)}
        steps={["Card type", "Card controls", "Merchant rules"]}
        currentStep={currentStep}
        showCloseButton
        actionButtons={[
          <Fragment key="back">
            {currentStep !== 0 && (
              <Button text="Back" size="large" variant="secondary" onClick={handlePrevStep} />
            )}
          </Fragment>,
          <Fragment key="continue">
            {currentStep === 1 && (
              <Button
                text="Continue"
                size="large"
                variant="primary"
                onClick={handleCardControlsStep}
              />
            )}
          </Fragment>,
          <Fragment key="createTemplate">
            {currentStep === 2 && (
              <Button
                text="Create template"
                size="large"
                variant="primary"
                isLoading={isCreateTemplateInProgress}
                onClick={() => createTemplate()}
              />
            )}
          </Fragment>,
        ]}
      >
        {currentStep === 0 && <CardBehaviorStep onSelect={selectCardBehavior} />}
        {currentStep === 1 && (
          <CardControlsStep
            cardBehavior={cardBehavior}
            setTemplateName={setTemplateName}
            setTemplateDescription={setTemplateDescription}
            setFrequency={setFrequency}
            setTotalCardLimit={setTotalCardLimit}
            setMaxDailyLimit={setMaxDailyLimit}
            setSingleTransactionLimit={setSingleTransactionLimit}
            totalCardLimit={totalCardLimit}
            maxDailyLimit={maxDailyLimit}
            singleTransactionLimit={singleTransactionLimit}
            errors={cardControlsErrors}
            isResetFrequencyControlsOpen={isResetFrequencyControlsOpen}
            setIsResetFrequencyControlsOpen={setIsResetFrequencyControlsOpen}
            isCardLimitControlsOpen={isCardLimitControlsOpen}
            setIsCardLimitControlsOpen={setIsCardLimitControlsOpen}
            frequency={frequency}
          />
        )}
        {currentStep === 2 && (
          <MerchantRulesStep
            errors={merchantRulesErrors}
            merchantRules={merchantRules}
            setMerchantRules={setMerchantRules}
            frequency={frequency}
            cardBehavior={cardBehavior as TCardBehavior}
            templateTotalCardLimit={totalCardLimit}
          />
        )}
      </Modal>
      <Modal
        open={isDiscardChangesModalOpen}
        title="Are you sure?"
        closeModal={() => setIsDiscardChangesModalOpen(false)}
        actionButtons={[
          <Button
            key="cancel"
            text="Cancel"
            size="large"
            variant="secondary"
            shape="rectangular"
            onClick={() => setIsDiscardChangesModalOpen(false)}
          />,
          <Button
            key="discard"
            text="Discard changes"
            size="large"
            variant="destructive"
            shape="rectangular"
            onClick={() => closeAllModals()}
          />,
        ]}
      >
        <Text variant="body">
          If you exit now, all of your progress will be deleted. Do you want to proceed?
        </Text>
      </Modal>
      <Modal
        open={isEmptyControlsModalOpen}
        title="Are you sure?"
        closeModal={() => setIsEmptyControlsModalOpen(false)}
        actionButtons={[
          <Button
            key="cancel"
            text="Cancel"
            size="large"
            variant="secondary"
            shape="rectangular"
            onClick={() => setIsEmptyControlsModalOpen(false)}
          />,
          <Button
            key="discard"
            text="Create"
            size="large"
            variant="primary"
            shape="rectangular"
            onClick={() => createTemplate(true)}
          />,
        ]}
      >
        <Text variant="body">
          You have not filled out any controls on this template. Do you want to proceed?
        </Text>
      </Modal>
    </>
  );
};

export default CreateCardTemplateModal;
