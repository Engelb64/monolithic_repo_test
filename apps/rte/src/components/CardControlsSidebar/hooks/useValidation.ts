import { useCallback, useState } from "react";
import dayjs from "dayjs";
import { z } from "zod";

import type { DateRange } from "@core/ui";

import { VALIDATION_ERRORS } from "../../CardIssue/utils";
import { checkDatesForConflict } from "../utils";

type ValidateFieldsParams = {
  autoCloseDate?: Date;
  isAutoCloseOpen?: boolean;
  isLockOpen?: boolean;
  isTemporaryLimitOpen?: boolean;
  limit?: number;
  lockEndDate?: Date;
  lockStartDate?: Date;
  temporaryLimit?: number;
  temporaryLimitDateRange?: DateRange;
};

export type ValidationErrors = {
  autoCloseDate?: string;
  limit?: string;
  lockEndDate?: string;
  lockStartDate?: string;
  temporaryLimit?: string;
  temporaryLimitDateRange?: string;
};

const limitSchema = z
  .number({ required_error: VALIDATION_ERRORS.EMPTY_AMOUNT })
  .min(1, { message: VALIDATION_ERRORS.EMPTY_AMOUNT })
  .max(9999999, { message: VALIDATION_ERRORS.BIG_AMOUNT })
  .refine(
    (value) => {
      const decimalGreaterThanZero = /^\d+\.\d*[1-9]+\d*$/.test(`${value}`);
      return !decimalGreaterThanZero;
    },
    { message: VALIDATION_ERRORS.INCORRECT_AMOUNT },
  );

const dateRangeSchema = z
  .object({
    from: z.date({
      invalid_type_error: "Please select a date range",
      required_error: "Please select a date range",
    }),
    to: z.date({
      invalid_type_error: "Please select a date range",
      required_error: "Please select a date range",
    }),
  })
  .refine((data) => !dayjs(data.from).startOf("day").isSame(dayjs(data.to).startOf("day"), "day"), {
    message: "The start and end dates cannot be the same.",
  });

const dateSchema = z.date({
  invalid_type_error: "Please select a date",
  required_error: "Please select a date",
});

export const useValidation = () => {
  const [errors, setErrors] = useState<ValidationErrors>({});

  const resetError = useCallback((field: keyof ValidationErrors) => {
    setErrors((prevErrors) => ({
      ...prevErrors,
      [field]: undefined,
    }));
  }, []);

  const validateLimit = useCallback((value?: number): string | undefined => {
    const result = limitSchema.safeParse(value);
    if (!result.success) {
      return result.error?.errors?.[0]?.message || "Invalid amount";
    }
    return undefined;
  }, []);

  const validateDateRange = useCallback((dateRange?: DateRange): string | undefined => {
    const result = dateRangeSchema.safeParse(dateRange);
    if (!result.success) {
      return result.error?.errors?.[0]?.message || "Invalid date range";
    }
    return undefined;
  }, []);

  const validateDate = useCallback((date?: Date): string | undefined => {
    const result = dateSchema.safeParse(date);
    if (!result.success) {
      return result.error?.errors?.[0]?.message || "Invalid date";
    }
    return undefined;
  }, []);

  const validateIsDateBeforeOrSame = useCallback((endDate: Date, startDate: Date) => {
    const isBefore = checkDatesForConflict({
      operator: "lte",
      dateToCompare: endDate,
      dateToCompareWithFrom: startDate,
    });
    if (isBefore) return "The end date cannot be the same as or earlier than the start date.";
    return undefined;
  }, []);

  const validateFields = useCallback(
    ({
      limit,
      isTemporaryLimitOpen,
      isAutoCloseOpen,
      temporaryLimit,
      temporaryLimitDateRange,
      autoCloseDate,
      lockStartDate,
      isLockOpen,
      lockEndDate,
    }: ValidateFieldsParams) => {
      const result: ValidationErrors = {};
      result.limit = validateLimit(limit);
      if (isTemporaryLimitOpen) {
        result.temporaryLimit = validateLimit(temporaryLimit);
        result.temporaryLimitDateRange = validateDateRange(temporaryLimitDateRange);
      }
      if (isAutoCloseOpen) {
        result.autoCloseDate = validateDate(autoCloseDate);
      }
      if (isLockOpen) {
        const error = validateDate(lockStartDate);
        result.lockStartDate = error;
        if (!error && lockEndDate && lockStartDate) {
          result.lockEndDate = validateIsDateBeforeOrSame(lockEndDate, lockStartDate);
        }
      }

      setErrors(result);
      if (Object.values(result).some(Boolean)) {
        return false;
      }
      return true;
    },
    [validateLimit, validateDateRange, validateDate, validateIsDateBeforeOrSame],
  );
  return { errors, validateFields, resetError };
};
