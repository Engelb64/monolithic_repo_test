import { useMemo } from "react";
import _isNil from "lodash/isNil";

import { RoleCode } from "@core/access-checker";

import { ExpenseValidationErrors } from "../utils/expense";

const useValidation = (expense, prioritizeRole) => {
  const expenseID = expense?.ID;
  const form = expense?.form;

  return useMemo(() => {
    if (prioritizeRole === RoleCode.FM) return {};

    const getErrors = (notReadyToSubmitReasons) => {
      const errs = [];
      const splitHasZeroAmount = !!notReadyToSubmitReasons?.find(
        (reason) => reason.trim() === "Split cannot have 0 amount",
      );
      const requiredFieldMissing = !!notReadyToSubmitReasons?.filter(
        (reason) => reason.trim() !== "Split cannot have 0 amount",
      )?.length;
      if (splitHasZeroAmount) errs.push({ type: ExpenseValidationErrors.SplitHasZeroAmount });
      if (requiredFieldMissing) errs.push({ type: ExpenseValidationErrors.RequiredFieldMissing });
      return errs;
    };
    const v =
      form?.areSplitsReadyToSubmit?.reduce((acc, areSplitReadyToSubmit) => {
        acc[areSplitReadyToSubmit.ID] = {
          isValid: !!areSplitReadyToSubmit.isExpenseReadyToSubmit,
          errs: getErrors(areSplitReadyToSubmit.notReadyToSubmitReasons),
        };
        return acc;
      }, {}) ?? {};

    v[expenseID] = form
      ? {
          isValid: _isNil(form.notReadyToSubmitReasons),
          errs: getErrors(form.notReadyToSubmitReasons),
        }
      : {};

    return v;
  }, [expenseID, form, prioritizeRole]);
};

export default useValidation;
