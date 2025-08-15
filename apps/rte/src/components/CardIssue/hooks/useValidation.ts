import { useCallback, useState } from "react";

import type { CardHolder, ValidationErrors } from "../types";
import { VALIDATION_ERRORS } from "../utils";

type ValidateFieldsParams = {
  cardHolder: CardHolder;
  isCustomNameChecked: boolean;
  limit: number | undefined;
};

export const useValidation = () => {
  const [errors, setErrors] = useState<ValidationErrors>({});

  const resetError = (field: keyof ValidationErrors) => {
    setErrors((prevErrors) => ({
      ...prevErrors,
      [field]: undefined,
    }));
  };

  const validateLimit = useCallback((value?: number) => {
    let errorMessage: string | undefined;
    const decimalGreaterThanZero = /^\d+\.\d*[1-9]+\d*$/.test(`${value}`);
    if (!value || value <= 0) {
      errorMessage = VALIDATION_ERRORS.EMPTY_AMOUNT;
    }
    if (decimalGreaterThanZero) {
      errorMessage = VALIDATION_ERRORS.INCORRECT_AMOUNT;
    }
    if (value && value > 9999999) {
      errorMessage = VALIDATION_ERRORS.BIG_AMOUNT;
    }
    return errorMessage;
  }, []);

  const validateUser = useCallback((userID?: string) => {
    let errorMessage: string | undefined;

    if (!userID) {
      errorMessage = VALIDATION_ERRORS.EMPTY_SELECT_CARDHOLDER;
    }
    return errorMessage;
  }, []);

  const validateUserName = useCallback((firstName?: string, lastName?: string) => {
    const result: {
      firstName?: string;
      lastName?: string;
    } = {};
    const regex = /^[A-Za-z\s]+$/;

    if (!firstName) {
      result.firstName = VALIDATION_ERRORS.EMPTY_CUSTOM_FIRST_NAME;
    } else if (!regex.test(firstName)) {
      result.firstName = VALIDATION_ERRORS.INCORRECT_INPUT_FIRST_NAME;
    } else if (firstName.length > 15) {
      result.firstName = VALIDATION_ERRORS.FIRST_NAME_LENGTH_ERROR;
    }

    if (!lastName) {
      result.lastName = VALIDATION_ERRORS.EMPTY_CUSTOM_LAST_NAME;
    } else if (!regex.test(lastName)) {
      result.lastName = VALIDATION_ERRORS.INCORRECT_INPUT_LAST_NAME;
    } else if (lastName.length > 20) {
      result.lastName = VALIDATION_ERRORS.LAST_NAME_LENGTH_ERROR;
    }
    return result;
  }, []);

  const validateFields = useCallback(
    ({ cardHolder, limit, isCustomNameChecked }: ValidateFieldsParams) => {
      const { cardHolderID, customFirstName, customLastName } = cardHolder;
      const result: ValidationErrors = {};
      result.limit = validateLimit(limit);
      result.cardholder = validateUser(cardHolderID);
      if (isCustomNameChecked) {
        const { firstName, lastName } = validateUserName(customFirstName, customLastName);
        result.firstName = firstName;
        result.lastName = lastName;
      }

      setErrors(result);
      if (Object.values(result).some(Boolean)) {
        return false;
      }
      return true;
    },
    [validateLimit, validateUser, validateUserName, setErrors],
  );
  return { errors, validateFields, resetError };
};
