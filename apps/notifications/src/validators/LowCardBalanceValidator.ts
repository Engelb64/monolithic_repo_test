import { isNil } from "lodash";

import { Validators } from "@core/service";

import type { IEmailNotification, IValidationError } from "../types";
import { BaseValidator } from "./BaseValidator";

export class LowCardBalanceValidator extends BaseValidator {
  protected schemaValidation = "LowThresholdUpdate";

  validateData(data: IEmailNotification): IValidationError[] {
    const errors = Validators.SchemaValidator.validate(data, this.getValidationSchema());
    if (errors.length) return errors;
    if (data.isEnabled) {
      this.validateRecipients(errors, data);
      this.validateThreshold(errors, data);
    }

    return errors;
  }

  private validateThreshold(errors: IValidationError[], data: IEmailNotification): void {
    if (isNil(data.meta) || typeof data.meta !== "object") {
      errors.push({
        property: "Meta",
        message: "Meta is not of a type object",
      });
      return;
    }
    if (isNil(data.meta.threshold)) {
      errors.push({
        property: "Threshold",
        message: "Threshold can't be empty",
      });
      return;
    }
    if (data.meta.threshold <= 0) {
      errors.push({
        property: "Threshold",
        message: "Threshold can't be less than or equal 0",
      });
    }
    if (data.meta.threshold > 1) {
      errors.push({
        property: "Threshold",
        message: "Threshold can't be greater than 1",
      });
    }
  }
}
