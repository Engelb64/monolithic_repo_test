import { isObject } from "lodash";

import { Validators } from "@core/service";

import type { IEmailNotification, IValidationError } from "../types";
import { BaseValidator } from "./BaseValidator";

export class RemindersValidator extends BaseValidator {
  protected schemaValidation = "RemindersUpdate";

  validateData(data: IEmailNotification): IValidationError[] {
    const errors = Validators.SchemaValidator.validate(data, this.getValidationSchema());
    if (errors.length) return errors;
    if (data.isEnabled) {
      this.validateRecipients(errors, data);
      this.validateDateOfWeeks(errors, data);
    }
    return errors;
  }

  protected validateDateOfWeeks(errors: IValidationError[], data: IEmailNotification): void {
    if (!data.meta) {
      errors.push({
        property: "Meta",
        message: "Meta is a required field",
      });
      return;
    }
    if (!isObject(data.meta) || !Array.isArray(data.meta.daysOfWeek) || !data.meta.frequency) {
      errors.push({
        property: "Meta",
        message: "Meta has invalid format",
      });
      return;
    }
    if (data?.meta?.daysOfWeek?.some((item) => item < 0)) {
      errors.push({
        property: "Days of week",
        message: "Days of week can't be less than 0",
      });
    }
    if (data?.meta?.daysOfWeek?.some((item) => item > 6)) {
      errors.push({
        property: "Days of week",
        message: "Days of week can't be greater than 6",
      });
    }
    if (data?.meta?.daysOfWeek?.length !== new Set(data?.meta?.daysOfWeek).size) {
      errors.push({
        property: "Days of week",
        message: "Days of week should contains uniq values",
      });
    }
  }
}
