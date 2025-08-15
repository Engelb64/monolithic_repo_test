import { useState } from "react";

import { validateLimits, type CardMerchantRules } from "@core/card-templates-sdk";

type CardControlsValidateFieldsParams = {
  isCardLimitControlsOpen: boolean;
  isResetFrequencyControlsOpen: boolean;
  title: string;
  maxDailyLimit?: number;
  singleTransactionLimit?: number;
  totalCardLimit?: number;
};

export const useCardControlsValidation = () => {
  const [errors, setErrors] = useState<{
    maxDailyLimit?: string;
    singleTransactionLimit?: string;
    title?: string;
    totalCardLimit?: string;
  }>({});

  const resetError = (field) => {
    setErrors((prevErrors) => ({
      ...prevErrors,
      [field]: undefined,
    }));
  };

  const validateFields = ({
    title,
    isResetFrequencyControlsOpen,
    isCardLimitControlsOpen,
    totalCardLimit,
    maxDailyLimit,
    singleTransactionLimit,
  }: CardControlsValidateFieldsParams) => {
    const result: Record<string, string> = {};
    if (!title) {
      result.title = "Please enter a name for the template";
    }
    if (title.toLocaleLowerCase().trim() === "no template") {
      result.title = "This template name already exists, please use a different one";
    }

    if (isResetFrequencyControlsOpen && isCardLimitControlsOpen) {
      validateLimits({ result, totalCardLimit, maxDailyLimit, singleTransactionLimit });
    }

    setErrors(result);
    return !Object.values(result).some(Boolean);
  };
  return { errors, validateFields, resetError };
};

export const useMerchantRulesValidation = () => {
  const [errors, setErrors] = useState({});

  const resetError = (field) => {
    setErrors((prevErrors) => ({
      ...prevErrors,
      [field]: undefined,
    }));
  };

  const validateFields = ({ merchantRules }: { merchantRules: CardMerchantRules }) => {
    const result: Record<string, string> = {};

    if (merchantRules.enabled && merchantRules?.limit?.length === 0 && !merchantRules.restrict) {
      result.merchantRules = "Please add a merchant category rule";
    }

    setErrors(result);
    return !Object.values(result).some(Boolean);
  };
  return { errors, validateFields, resetError };
};
