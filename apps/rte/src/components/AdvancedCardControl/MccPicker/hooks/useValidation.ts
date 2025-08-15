import { useState } from "react";

import { validateLimits } from "@core/card-templates-sdk";

type ValidateFieldsParams = {
  controlType?: string;
  maxDailyLimit?: number;
  singleTransactionLimit?: number;
  templateTotalCardLimit?: number;
  totalCardLimit?: number;
};

type ValidationErrors = {
  maxDailyLimit?: string;
  singleTransactionLimit?: string;
  totalCardLimit?: string;
};

export const useValidation = () => {
  const [errors, setErrors] = useState<ValidationErrors>({});

  const resetError = (field) => {
    setErrors((prevErrors) => ({
      ...prevErrors,
      [field]: undefined,
    }));
  };

  const validateFields = ({
    totalCardLimit,
    maxDailyLimit,
    singleTransactionLimit,
    templateTotalCardLimit,
    controlType,
  }: ValidateFieldsParams) => {
    const result: Record<string, string> = {};

    if (controlType === "spendingLimit") {
      validateLimits({ result, totalCardLimit, maxDailyLimit, singleTransactionLimit });

      if (totalCardLimit && templateTotalCardLimit && totalCardLimit > templateTotalCardLimit) {
        result.totalCardLimit = "Limit cannot exceed the template’s total card limit";
      }
    }

    setErrors(result);
    return !Object.values(result).some(Boolean);
  };
  return { errors, validateFields, resetError };
};
